// Rules check for the shell simulators. No browser needed:
//
//     node tools/check-sim-rules.mjs
//
// Loads the guide's data and dist/sim-core.js, then raises a Tama on every shell several ways,
// one simulated minute at a time. It checks that:
//
//   - a Kid fed mostly one food cell becomes that cell's Young family, and mixed food the fourth one;
//   - food cells: five points make one, four at most with the oldest replaced, any food of the shell counts, and an
//     older save keeps its cells;
//   - fields: a Kid keeps its character when it moves and becomes the new field's Kid after an hour there, while a
//     Young or an adult cannot move, and an older save's adult is back in its own field;
//   - a sleeping Tama can be fed, and poop cleaned while it sleeps;
//   - playdates: hearts, a fight, a meal, and two adults at four hearts starting a family on both shells;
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
const savedItems = new Map();
globalThis.localStorage = { getItem: (key) => savedItems.get(key) ?? null, setItem: (key, value) => savedItems.set(key, value) };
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
    if (!T.switchField(restored, visited) || restored.field !== visited || t.id !== offered || t.field !== earned) fail(shell + ': the Kid did not keep its character on its own later move');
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
    j_red: [5000, 1], j_blue: [5000, 1], j_green: [5000, 1], s_softserve: [3000, 5], s_tea: [3000, 20], j_pink: [5000, 1], j_sky: [5000, 1], j_purple: [5000, 1], s_cotton: [3000, 5], s_soda: [3000, 5], s_pancake: [3000, 20] }; // prettier-ignore
  for (const [key, [price, happy]] of Object.entries(want)) {
    const row = T.SNACKS.find((r) => r[0] === key);
    if (!row || row[2] !== price || row[3] !== happy) fail('snacks: ' + key + ' should cost ' + price + ' and give ' + happy + ' Happy');
  }
  const fx = (key) => (T.SNACKS.find((r) => r[0] === key) || [])[5];
  if (fx('s_pancake') !== 'full' || fx('s_softserve') !== 'poop' || fx('s_soda') !== 'sparkle' || fx('s_tea') !== 'nap' || !['j_pink', 'j_sky', 'j_purple'].every((k) => /:pastel$/.test(fx(k)))) fail('snacks: an effect differs from the guide');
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
  const laterStock = [['s_popcorn', late ? 4 : 7], ['s_pancake', late ? 4 : 7], ['j_green', late ? 5 : 8], ['s_cotton', late ? 6 : 9]];
  // Sunsun Orange and White Slushy: Orange Tropics and White Glacier only, from Level 5 (Paradise Tools), at GMMan's 3,000 G.
  if (late) laterStock.push(['j_orange', 5], ['j_white', 5]);
  else if (T.snacksFor(shop).some((r) => r[0] === 'j_orange' || r[0] === 'j_white')) fail(shell + ': Sunsun Orange or White Slushy on sale outside Orange Tropics and White Glacier');
  if (late) {
    const drinks = T.snacksFor(shop).filter((r) => r[0] === 'j_orange' || r[0] === 'j_white');
    if (drinks.length !== 2 || drinks.some((r) => r[2] !== 3000 || r[3] !== 1)) fail(shell + ': Sunsun Orange and White Slushy should cost 3000 and give 1 Happy');
    const levels = T.snacksFor(shop).map((r) => r[4]);
    if (levels.some((lv, i) => i && lv < levels[i - 1])) fail(shell + ': the snack shop is out of level order');
    const t = T.newEgg(shop);
    t.stage = 'kid';
    for (const [key, hue] of [['j_orange', 30], ['j_white', 360]]) {
      shop.snack[key] = 1;
      const fed = T.snack(shop, key);
      if (!fed.ok || t.hue !== hue || t.pastel || !shop.sets.colors.includes('h' + hue)) fail(shell + ': ' + key + ' did not dye the Tama (hue ' + t.hue + ')');
    }
    Object.assign(t, { hue: 0, pastel: false });
  }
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
  // Orange, White and Neon expand at Level 10 (Bandai's FAQ, "Orange Tropics / White Glacier devices or later";
  // the Neon manual, p. 25).
  const wide = late || shell === 'neon';
  if (T.canExpand(s) !== wide) fail(shell + ': wrong shells can expand');
  if (T.expandField(s, first) !== wide || s.gp !== (wide ? 20000 : 30000)) fail(shell + ': expansion availability or price');
  if (T.expandField(s, first) || T.expandField(s, 'unknown') || s.gp !== (wide ? 20000 : 30000)) fail(shell + ': repeat or foreign expansion purchase');
  const restored = JSON.parse(JSON.stringify(s));
  const cap = wide ? 8 : 4;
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
// ---------- Fields ----------
// Bandai's manual lets the owner move to another field and says that Young and adult characters cannot (checked
// above). A Kid that moves keeps its character, and becomes the new field's Kid after an hour there (Tamagotchi Wiki,
// Tama Field). Sources are beside TSIM.switchField and kidMove in dist/sim-core.js.
const noonOf = () => {
  const d = new Date(ten);
  d.setHours(12, 0, 0, 0);
  return d.getTime();
};
const kidAt = (shell, fid) => {
  const s = T.start(shell);
  s.boot = 2;
  s.clock = noonOf();
  s.fields = [...MB[shell].fields];
  s.field = fid;
  const t = T.newEgg(s);
  Object.assign(t, { stage: 'kid', id: AT.fields[fid].kid, field: fid, since: s.clock, born: s.clock, poopAt: s.clock + 864e5 });
  return s;
};
// Feed a Kid one food until it has earned `cells` more food cells of that kind.
const feedCells = (s, fid, cell, cells) => {
  const it = FC[fid][cell].items.find((x) => x.points === 1) || FC[fid][cell].items[0];
  s.food[it.id] = 99;
  for (let k = 0; k < (cells * T.TUNE.foodPoint) / it.points; k++) {
    s.tama.hunger = 0;
    const res = T.feed(s, String(it.id));
    if (!res.ok) return fail(s.shell + ' ' + fid + ': could not feed ' + it.name + ' (' + res.why + ')');
  }
};
for (const shell of M.map((m) => m.id)) {
  const [home, away, third] = MB[shell].fields,
    kid = (fid) => AT.fields[fid].kid,
    tag = shell + ' fields: ';
  // A field that is not open yet cannot be visited.
  {
    const s = kidAt(shell, home);
    s.fields = [home];
    if (T.switchField(s, away) || s.field !== home) fail(tag + 'went to a field that is not open');
    if (T.switchField(s, home)) fail(tag + 'switching to the field already on screen should do nothing');
  }
  // A Kid comes along and keeps its character and its food cells; going home before the hour is up changes nothing.
  {
    const s = kidAt(shell, home),
      t = s.tama;
    feedCells(s, home, 0, 1);
    if (T.foodIcons(t).join() !== home + ':0') fail(tag + 'a Kid fed five points of one food did not get its food cell: ' + T.foodIcons(t));
    if (!T.switchField(s, away)) fail(tag + 'a Kid could not move');
    if (t.id !== kid(home) || t.field !== home || s.field !== away) fail(tag + 'a Kid changed character the moment it moved');
    if (!s.planet.switched) fail(tag + 'the first field switch was not recorded for the planet level');
    T.advance(s, 14, true);
    if (T.fieldCells(t).join() !== [home, home, home, home].join()) fail(tag + 'field cells changed before 15 minutes: ' + T.fieldCells(t));
    T.advance(s, 45, true);
    if (t.id !== kid(home) || T.fieldCells(t).join() !== [home, away, away, away].join()) fail(tag + 'after 59 minutes away the Kid should still be itself, with three new field cells: ' + t.id + ' ' + T.fieldCells(t));
    if (!T.switchField(s, home) || t.move || t.id !== kid(home) || T.foodIcons(t).length !== 1 || T.fieldCells(t).join() !== [home, home, home, home].join())
      fail(tag + 'going home before the hour did not keep the Kid as it was');
    // Another field starts the hour again.
    T.switchField(s, away);
    T.advance(s, 59, true);
    T.switchField(s, third);
    T.advance(s, 59, true);
    if (t.id !== kid(home) || t.field !== home || T.foodIcons(t).length !== 1) fail(tag + 'a second move did not start the hour again');
    // The hour only counts while the Kid is awake.
    t.asleep = true;
    const night = new Date(s.clock);
    night.setHours(23, 0, 0, 0);
    s.clock = night.getTime();
    T.advance(s, 120, true);
    if (t.id !== kid(home) || !t.asleep) fail(tag + 'a sleeping Kid changed field');
    s.clock = noonOf() + 864e5;
    t.asleep = false;
    t.since = s.clock;
    s.notes = [];
    T.advance(s, 1, true);
    if (t.id !== kid(third) || t.field !== third || t.move || T.foodIcons(t).length || t.pts.join() !== '0,0,0' || Object.keys(t.fpt).length)
      fail(tag + 'an hour in another field did not make its Kid with cleared food cells: ' + t.id + ' ' + JSON.stringify(T.foodIcons(t)));
    if (!s.notes.some((n) => n.kind === 'moved' && n.from === kid(home) && n.to === kid(third)) || s.notes.some((n) => n.kind === 'evolve'))
      fail(tag + 'the quiet change of Kid was not reported as such');
    if (!s.log.includes(kid(third))) fail(tag + 'the new Kid was not added to the collection');
  }
  // A Kid that is due to grow up while away waits; settled, it grows into the new field's fourth Young.
  {
    const s = kidAt(shell, home),
      t = s.tama;
    feedCells(s, home, 1, 2);
    t.since = s.clock - T.TUNE.kid * T.MIN;
    T.switchField(s, away);
    T.advance(s, 30, true);
    if (t.stage !== 'kid') fail(tag + 'a Kid grew up while between two fields');
    T.advance(s, 31, true);
    if (t.stage !== 'young' || t.field !== away || t.id !== AT.fields[away].branches[3].id) fail(tag + 'a Kid settled in a new field did not become its fourth Young: ' + t.stage + ' ' + t.id);
  }
  // At home, the same Kid grows into the Young its food cells chose.
  {
    const s = kidAt(shell, home),
      t = s.tama;
    feedCells(s, home, 1, 2);
    T.switchField(s, away);
    T.advance(s, 30, true);
    T.switchField(s, home);
    t.since = s.clock - T.TUNE.kid * T.MIN;
    T.advance(s, 1, true);
    if (t.stage !== 'young' || t.field !== home || t.id !== AT.fields[home].branches[1].id) fail(tag + 'a visit to another field spoiled the Young: ' + t.id);
  }
  // Kept between fields for four hours past its time, a Kid becomes Bbmarutchi, with mixed field cells.
  {
    const s = kidAt(shell, home),
      t = s.tama;
    t.since = s.clock - T.TUNE.kid * T.MIN;
    for (let k = 0; k < 9 && t.stage === 'kid'; k++) {
      T.switchField(s, k % 2 ? third : away);
      T.advance(s, 30, true);
    }
    if (t.stage !== 'bb' || t.id !== AT.bb || Object.keys(t.cells).length < 2 || t.field !== s.field) fail(tag + 'a Kid kept between fields did not become Bbmarutchi: ' + t.stage + ' ' + JSON.stringify(t.cells));
  }
  // A Young, an adult and Bbmarutchi cannot move: the switch is refused and nothing changes.
  for (const stage of ['young', 'adult', 'bb']) {
    const s = kidAt(shell, home),
      t = s.tama,
      id = stage === 'bb' ? AT.bb : stage === 'young' ? AT.fields[home].branches[0].id : AT.fields[home].branches[0].adults[1];
    Object.assign(t, { stage, id, branch: 0 });
    if (T.switchField(s, away) || s.field !== home || t.field !== home || t.id !== id || s.planet.switched) fail(tag + 'a ' + stage + ' changed field');
    t.poopAt = s.clock;
    T.advance(s, 3, false);
    if (s.poops.length !== 1 || s.poops[0].field !== home || T.cleanPoop(s).n !== 1) fail(tag + 'a ' + stage + "'s poop was not in its own field");
    // A game saved while an adult stood in another field (it could walk there before December 11, 2026) opens with
    // the adult, and its owner, back in the field it was raised in.
    const old = JSON.parse(JSON.stringify(s));
    old.field = away;
    T.store.shells[shell] = old;
    const loaded = T.game(shell);
    if (loaded.field !== home || loaded.tama.field !== home || loaded.tama.id !== id) fail(tag + 'an older save left a ' + stage + ' outside its own field');
  }
  // A Baby comes along, and the 15 minutes toward its next field cell start again. An egg comes along too, except
  // between Neon's planets, where only a Baby or a Kid moves.
  {
    const s = kidAt(shell, home),
      t = s.tama;
    Object.assign(t, { stage: 'baby', id: AT.baby, cells: {}, cAcc: 14, up: 20 });
    if (!T.switchField(s, away) || t.field !== away || t.cAcc !== 0) fail(tag + 'a Baby that moved did not start its cell timer again');
    T.advance(s, T.TUNE.cell, true);
    if (t.cells[away] !== 1 || t.cells[home]) fail(tag + 'a Baby did not gather the cell of the field it moved to');
    t.stage = 'egg';
    const went = T.switchField(s, third);
    if (shell === 'neon' ? went || t.field !== away : !went || t.field !== third) fail(tag + 'an egg ' + (shell === 'neon' ? 'moved between planets' : 'did not come along'));
  }
}

// ---------- Food cells ----------
// Five points of one kind make a food cell; four cells at most, and a fifth takes the oldest one's place; the kind
// with the most cells chooses the Young (Tamagotchi Wiki, Paradise character list; TamaVault's food guide).
for (const shell of M.map((m) => m.id)) {
  const [home, away] = MB[shell].fields,
    tag = shell + ' food cells: ',
    cellsOf = (s) => T.foodIcons(s.tama).map((k) => k.split(':')[1]).join('');
  {
    const s = kidAt(shell, home),
      t = s.tama,
      one = FC[home][0].items.find((x) => x.points === 1);
    s.food[one.id] = 9;
    for (let k = 1; k <= 4; k++) {
      t.hunger = 0;
      const res = T.feed(s, String(one.id));
      if (!res.cell || res.cell.gained || res.cell.points !== k || T.foodIcons(t).length) fail(tag + 'a cell appeared before five points');
    }
    t.hunger = 0;
    const fifth = T.feed(s, String(one.id));
    if (!fifth.cell || fifth.cell.gained !== 1 || fifth.cell.name !== FC[home][0].cell || !fifth.cell.own || cellsOf(s) !== '0') fail(tag + 'the fifth point did not make a food cell');
    if (T.youngBranch(t) !== 0) fail(tag + 'one food cell did not choose its Young');
    feedCells(s, home, 0, 3);
    if (cellsOf(s) !== '0000') fail(tag + 'four cells of one kind expected: ' + cellsOf(s));
    feedCells(s, home, 1, 1);
    if (cellsOf(s) !== '0001' || T.youngBranch(t) !== 0) fail(tag + 'a fifth cell did not take the place of the oldest: ' + cellsOf(s));
    feedCells(s, home, 1, 1);
    if (cellsOf(s) !== '0011' || T.youngBranch(t) !== 3) fail(tag + 'two kinds in equal number should give the fourth Young: ' + cellsOf(s));
    feedCells(s, home, 1, 1);
    if (cellsOf(s) !== '0111' || T.youngBranch(t) !== 1) fail(tag + 'the newer kind should lead now: ' + cellsOf(s));
    // A cooked meal is worth four points, so five points can arrive in two bites and carry one point over.
    const meal = FC[home][2].items.find((x) => x.points === 4);
    s.food[meal.id] = 2;
    t.hunger = 0;
    T.feed(s, String(meal.id));
    t.hunger = 0;
    const second = T.feed(s, String(meal.id));
    if (second.cell.gained !== 1 || second.cell.points !== 8 || cellsOf(s) !== '1112') fail(tag + 'two cooked meals should make one cell and keep three points: ' + cellsOf(s));
  }
  // Food of another field of the shell makes its own kind of cell, which cannot choose this field's Young.
  {
    const s = kidAt(shell, home),
      t = s.tama;
    feedCells(s, away, 2, 2);
    if (T.foodIcons(t).join() !== [away + ':2', away + ':2'].join() || t.pts.join() !== '0,0,0' || t.fpt[away + ':2'] !== 2 * T.TUNE.foodPoint)
      fail(tag + 'food of another field did not make its own cells: ' + T.foodIcons(t) + ' ' + JSON.stringify(t.fpt));
    if (T.youngBranch(t) !== 3) fail(tag + 'a leading food of another field should give the fourth Young');
    feedCells(s, home, 2, 3);
    if (T.youngBranch(t) !== 2 || T.foodIcons(t).length !== 4) fail(tag + 'the field own food did not take the lead back');
  }
  // Only a Kid makes food cells.
  for (const stage of ['young', 'adult']) {
    const s = kidAt(shell, home);
    s.tama.stage = stage;
    feedCells(s, home, 0, 2);
    if (T.foodIcons(s.tama).length || s.tama.pts.join() !== '0,0,0') fail(tag + 'a ' + stage + ' gained food cells');
  }
  // A game saved before cells were kept in order: the cells come from its food points, with the same Young ahead.
  for (const [pts, cells, branch] of [[[10, 5, 0], '100', 0], [[10, 10, 0], '0011', 3], [[30, 0, 0], '0000', 0], [[5, 5, 5], '012', 3], [[15, 10, 5], '1000', 0], [[0, 0, 0], '', 3], [[4, 4, 9], '2', 2]]) {
    const s = kidAt(shell, home),
      t = s.tama;
    t.pts = pts;
    delete t.icons;
    delete t.fpt;
    delete t.uid;
    const old = JSON.parse(JSON.stringify(s));
    if (T.youngBranch(old.tama) !== branch) fail(tag + 'an older save with points ' + pts + ' heads for Young ' + T.youngBranch(old.tama) + ', expected ' + branch);
    T.store.shells[shell] = old;
    const loaded = T.game(shell);
    if (cellsOf(loaded) !== cells || !loaded.tama.uid || !loaded.friends) fail(tag + 'an older save with points ' + pts + ' loaded with cells "' + cellsOf(loaded) + '", expected "' + cells + '"');
    // It goes on eating as before.
    loaded.tama.hunger = 0;
    loaded.food[FC[home][0].items[0].id] = 1;
    if (!T.feed(loaded, String(FC[home][0].items[0].id)).ok) fail(tag + 'an older save could not eat');
  }
}

// ---------- Asleep ----------
// A sleeping Tama can be fed and stays asleep, and poop can be cleaned while it sleeps (the owner's instruction,
// December 10, 2026). A bath and a game still wait until it wakes.
for (const shell of M.map((m) => m.id)) {
  const home = MB[shell].start,
    s = kidAt(shell, home),
    t = s.tama,
    night = new Date(s.clock);
  night.setHours(23, 30, 0, 0);
  s.clock = night.getTime();
  T.advance(s, 1, false);
  if (!t.asleep || T.awake(s)) fail(shell + ' asleep: the Kid should be asleep at 11:30 PM');
  t.hunger = 0;
  t.happy = 0;
  const before = T.riceBalls(t),
    fed = T.feed(s, 'pellets');
  if (!fed.ok || T.riceBalls(t) !== before + 1 || !t.asleep) fail(shell + ' asleep: a sleeping Tama could not be fed, or woke up');
  const it = FC[home][0].items.find((x) => x.points === 4);
  s.food[it.id] = 2;
  T.feed(s, String(it.id));
  t.hunger = 0;
  if (!T.feed(s, String(it.id)).cell || T.foodIcons(t).length !== 1 || !t.asleep) fail(shell + ' asleep: food eaten asleep did not count toward a food cell');
  const snack = T.snacksFor(s).find((r) => r[0] === 'jelly') || T.snacksFor(s)[0];
  s.snack[snack[0]] = 1;
  if (!T.snack(s, snack[0]).ok || t.happy <= 0 || !t.asleep || t.nap) fail(shell + ' asleep: a sleeping Tama could not have a snack, or its sleep changed');
  const nap = T.snacksFor(s).find((r) => r[5] === 'nap');
  if (nap) {
    s.snack[nap[0]] = 1;
    const res = T.snack(s, nap[0]);
    if (!res.ok || res.fx === 'nap' || t.nap || !t.asleep) fail(shell + ' asleep: ' + nap[1] + ' changed the sleep of a Tama already asleep');
  }
  s.poops.push({ field: home, x: 0.5, y: 0.5, at: s.clock, dark: false });
  const fuel = s.fuel,
    cleaned = T.cleanPoop(s);
  if (cleaned.n !== 1 || s.poops.length || s.fuel !== fuel + 6 || !t.asleep) fail(shell + ' asleep: poop could not be cleaned while the Tama slept');
  if (T.bath(s)) fail(shell + ' asleep: a sleeping Tama was bathed');
  T.advance(s, 30, false);
  if (!t.asleep) fail(shell + ' asleep: the Tama woke in the night after being fed');
  // Nothing to feed: an egg and a Tama Star.
  t.stage = 'egg';
  if (T.feed(s, 'pellets').why !== 'gone' || T.snack(s, snack[0]).ok) fail(shell + ' asleep: an egg was fed');
}

// ---------- Playdates ----------
// Hearts, a fight, a meal and a family follow GMMan's notes from the firmware
// (https://github.com/GMMan/tama-para-research/blob/master/gameplay/playdate.md); see TSIM.playdate.
{
  const pair = (a, b, set = {}) => {
    const s = kidAt(a, MB[a].start),
      o = kidAt(b, MB[b].start);
    for (const side of [s, o]) {
      const f = AT.fields[side.tama.field];
      Object.assign(side.tama, { hunger: 20, happy: 20 }, set.stage === 'adult' ? { stage: 'adult', branch: 0, id: f.branches[0].adults[0] } : set.stage ? { stage: set.stage, id: f.branches[0].id, branch: 0 } : {});
    }
    return [s, o];
  };
  // Species rank: 0 until adult, then 4 down to 1 by the care the adult needs, and 5 for a secret character.
  for (const [fid, f] of Object.entries(AT.fields))
    for (const [bi, b] of f.branches.entries())
      b.adults.forEach((id, tier) => {
        if (T.speciesRank({ stage: 'adult', id, field: fid, branch: bi }) !== 4 - tier) fail('playdate: ' + id + ' in ' + fid + ' should rank ' + (4 - tier));
      });
  for (const sp of AT.specials) if (T.speciesRank({ stage: 'adult', id: sp.id, field: sp.field, branch: 0 }) !== 5) fail('playdate: secret ' + sp.id + ' should rank 5');
  for (const stage of ['baby', 'kid', 'young']) if (T.speciesRank({ stage, id: AT.baby, field: 'land', branch: -1 }) !== 0) fail('playdate: a ' + stage + ' should rank 0');
  if (T.speciesRank({ stage: 'bb', id: AT.bb, field: 'land', branch: -1 }) !== 1) fail('playdate: Bbmarutchi rank changed');
  for (const [a, b, want] of [[5, 0, 4], [0, 5, 4], [0, 3, 1], [4, 0, 1], [2, 3, 3], [4, 1, 1], [1, 4, 1], [4, 4, 4], [3, 1, 2]])
    if (T.firstHearts(a, b) !== want) fail('playdate: ranks ' + a + ' and ' + b + ' should start at ' + want + ' hearts, got ' + T.firstHearts(a, b));
  for (const id of [...T.PREDATORS, ...T.PREY]) if (!AT.names[id]) fail('playdate: unknown predator or prey ' + id);
  if (T.PREDATORS.some((id) => T.PREY.includes(id))) fail('playdate: a character is both predator and prey');

  // Two Young meet: one heart, a second after they play, and each remembers the other's shell for the secret adult.
  {
    const [s, o] = pair('pink', 'blue', { stage: 'young' });
    if (T.met(s, o) || T.hearts(s, o) !== 1) fail('playdate: two Young should start at one heart');
    const res = T.playdate(s, o);
    if (!res || res.kind !== 'play' || res.before !== 1 || res.after !== 2 || res.breed) fail('playdate: two Young at play: ' + JSON.stringify(res));
    if (T.hearts(s, o) !== 2 || T.hearts(o, s) !== 2 || !T.met(s, o) || !T.met(o, s)) fail('playdate: the hearts were not kept on both shells');
    if (s.tama.linked.join() !== 'blue' || o.tama.linked.join() !== 'pink') fail('playdate: the Young did not record each other for the secret adult');
    if (s.miss.connection !== 1 || o.miss.connection !== 1) fail('playdate: the Connection mission did not count on both shells');
    // Love-Love Ice Cream on one side adds two hearts; on both, three; four is the most.
    s.tama.love = true;
    if (T.playdate(s, o).after !== 4) fail('playdate: love on one side should add two hearts');
    const [s2, o2] = pair('pink', 'blue', { stage: 'young' });
    s2.tama.love = o2.tama.love = true;
    if (T.playdate(s2, o2).after !== 4) fail('playdate: love on both sides should add three hearts');
    if (T.playdate(s2, o2).after !== 4) fail('playdate: hearts went past four');
    if (T.playdate(s2, o2).breed) fail('playdate: two Young at four hearts were offered a family');
    // A new egg on either side starts again.
    T.nextEgg(o2);
    o2.tama.stage = 'young';
    if (T.met(s2, o2) || T.hearts(s2, o2) !== 1) fail('playdate: hearts carried over to a new Tama');
    // Asleep, or with nobody there, there is no playdate.
    s.tama.asleep = true;
    if (T.playdate(s, o) !== null) fail('playdate: a sleeping Tama went on a playdate');
    s.tama.asleep = false;
    o.tama.stage = 'egg';
    if (T.playdate(s, o) !== null || T.playdate(s, s) !== null) fail('playdate: a playdate with an egg, or with itself');
  }
  // Two hungry or unhappy Tamas fight, and no heart is won. One in good shape is enough to play.
  {
    const [s, o] = pair('jade', 'orange', { stage: 'young' });
    s.tama.hunger = 3; // one rice ball
    o.tama.happy = 5;
    const res = T.playdate(s, o);
    if (res.kind !== 'fight' || res.after !== res.before || res.breed || T.hearts(s, o) !== 1) fail('playdate: two low Tamas should fight and win no heart: ' + JSON.stringify(res));
    o.tama.happy = 6;
    if (T.playdate(s, o).kind !== 'play') fail('playdate: one side in good shape should be enough to play');
  }
  // A predator and its prey: a meal when either is not full. The one eaten goes home clean, with biofuel.
  {
    const [s, o] = pair('pink', 'blue', { stage: 'adult' });
    Object.assign(s.tama, { id: 'gumax', branch: 0 });
    Object.assign(o.tama, { id: 'otototchi', branch: 2 });
    o.fuel = 70;
    o.tama.washAt = 0;
    if (T.playdate(s, o).kind !== 'play') fail('playdate: a full predator and full prey should simply play');
    o.tama.hunger = 17; // five rice balls
    const res = T.playdate(s, o);
    if (res.kind !== 'eat' || res.eater !== 'pink' || res.eaten !== 'blue' || res.after !== res.before) fail('playdate: a predator should eat its prey when one is not full: ' + JSON.stringify(res));
    if (o.fuel !== 100 || o.tama.washAt !== o.clock || o.tama.stage !== 'adult' || o.tama.id !== 'otototchi') fail('playdate: the one eaten should come home unhurt, clean and with biofuel');
    // The other way round, from the prey's own shell.
    const back = T.playdate(o, s);
    if (back.kind !== 'eat' || back.eater !== 'pink' || back.eaten !== 'blue') fail('playdate: started from the prey, the predator should still be the one that eats');
  }
  // Two adults of the same rank meet at four hearts and may start a family at once; both must say yes (the screen
  // asks twice), and then both shells get an egg of the two.
  {
    const [s, o] = pair('pink', 'white', { stage: 'adult' });
    Object.assign(s.tama, { hue: 120, pastel: false, eyes: '' });
    Object.assign(o.tama, { hue: 0, pastel: true, eyes: 'mametchi' });
    const mine = s.tama.id,
      theirs = o.tama.id,
      res = T.playdate(s, o);
    if (res.kind !== 'play' || res.before !== 4 || !res.breed) fail('playdate: two adults of one rank should be offered a family: ' + JSON.stringify(res));
    const gens = [s.planet.gens, o.planet.gens],
      genes = T.breedTogether(s, o);
    if (!genes || s.tama.stage !== 'egg' || o.tama.stage !== 'egg') fail('playdate: a family did not bring an egg to both shells');
    if (s.released[MB.pink.start].at(-1).id !== mine || o.released[MB.white.start].at(-1).id !== theirs) fail('playdate: the parents did not move into their own fields');
    if (s.planet.gens !== gens[0] + 1 || o.planet.gens !== gens[1] + 1) fail('playdate: a new generation was not counted on both shells');
    for (const [side, g] of [[s, genes.pink], [o, genes.white]]) {
      if (side.tama.eyes !== g.eyes || side.tama.hue !== g.hue || side.tama.pastel !== g.pastel) fail('playdate: the egg does not carry the genes that were reported');
      if (![mine, 'mametchi'].includes(g.eyes) || !((g.hue === 120 && g.pastel === false) || (g.hue === 0 && g.pastel === true))) fail('playdate: the egg has genes of neither parent: ' + JSON.stringify(g));
    }
    if (s.miss.breed || o.miss.breed) fail('playdate: a family through Connection was counted as the Help menu Breed');
    if (T.breedTogether(s, o) !== null) fail('playdate: two eggs started a family');
  }
  // Adults of different ranks need more playdates first: 4 and 1 start at one heart.
  {
    const [s, o] = pair('pink', 'blue', { stage: 'adult' });
    o.tama.id = AT.fields[o.tama.field].branches[0].adults[3];
    const seen = [];
    for (let k = 0; k < 4; k++) {
      const res = T.playdate(s, o);
      seen.push(res.before + '>' + res.after + (res.breed ? '!' : ''));
    }
    if (seen.join(' ') !== '1>2 2>3 3>4 4>4!') fail('playdate: ranks 4 and 1 should need three playdates before a family: ' + seen.join(' '));
    // Bbmarutchi cannot.
    Object.assign(o.tama, { stage: 'bb', id: AT.bb });
    if (T.playdate(s, o).breed || T.breedTogether(s, o) !== null) fail('playdate: Bbmarutchi was offered a family');
  }
  // A save from before playdates kept hearts.
  {
    const [s, o] = pair('pink', 'blue', { stage: 'young' });
    delete s.friends;
    delete o.friends;
    const res = T.playdate(s, o);
    if (!res || res.after !== 2 || T.hearts(o, s) !== 2) fail('playdate: an older save could not keep hearts');
  }
}

// Every Kid, Young and adult a shell can raise in its fields, and every adult My Lab's Tama Search can meet, has its
// sprites in that firmware's collection of a sprite pack, so device graphics never fall back to a guide picture
// for one of them (tools/sim-data/README.md). The Forest field's Roar Young, Panbootchi and Rushraditchi went
// missing on Orange Tropics, White Glacier and My Lab until December 8, 2026.
// Named against GMMan's item pictures and the sprite browser's main sheets in each collection.
const snackPictures = {
  water: [1100, 1102, 1104, 1093], jade: [1296, 1298, 1332, 1331],
  tropical: [1761, 1763, 1797, 1796], neon: [2126, 2128, 2130, 2119],
};
const raisable = (fields, adultsOnly) =>
  fields.flatMap((fid) => [...(adultsOnly ? [] : [AT.fields[fid].kid]), ...AT.fields[fid].branches.flatMap((b) => [...(adultsOnly ? [] : [b.id]), ...b.adults])]);
for (const [shell, info] of Object.entries(T.SHELLS)) {
  const { fields, roles } = SD.fw[info.fw];
  const pictures = ['s_love', 's_softserve', 's_randomjelly', 'j_green'].map((key) => roles[key]);
  if (pictures.some((id, i) => id !== snackPictures[info.fw][i])) fail(shell + ': incorrect pack snack picture ' + pictures);
  for (const fid of MB[shell].fields) {
    if (!Number.isInteger(fields[fid]?.hatch) || fields[fid].hatch === fields[fid].egg) fail(shell + ': missing hatching sheet for ' + fid);
  }
  const missing = raisable(MB[shell].fields, false).filter((id) => !SD.fw[info.fw].chars[id]);
  if (missing.length) fail(shell + ': no sprites in the ' + info.fw + ' collection for ' + [...new Set(missing)].join(', '));
}
const labMissing = raisable(Object.keys(SD.fw.mylab.labfields), true).filter((id) => !SD.fw.mylab.chars[id]);
if (labMissing.length) fail('My Lab: no sprites for ' + [...new Set(labMissing)].join(', '));
console.log('shells:', M.length, '· lives raised:', M.length * 5);
console.log('problems:', problems);
process.exit(problems ? 1 : 0);
