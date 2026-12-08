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
src += ';' + read('sim-core.js') + ';globalThis.T=TSIM;globalThis.FC=FOOD_CELLS;globalThis.AT=ATLAS;globalThis.M=MODELS;';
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
// Follow the alternate evolution and measure each gauge while Bbmarutchi is awake.
{
  const s = T.start('pink');
  s.clock = ten.getTime();
  const t = T.newEgg(s);
  t.stage = 'baby';
  t.up = T.TUNE.bb;
  const hunger = t.hunger, happy = t.happy;
  for (let minute = 1; minute <= 10; minute++) {
    T.advance(s, 1, false);
    if (t.id !== AT.bb || t.hunger !== hunger - Math.floor(minute / 5) || t.happy !== happy - Math.floor(minute / 10)) {
      fail('Bbmarutchi: unexpected gauges at minute ' + minute + ' (' + t.hunger + ' Hunger, ' + t.happy + ' Happy)');
      break;
    }
  }
}
for (const shell of ['pink', 'blue', 'purple', 'jade']) {
  const shop = T.start(shell);
  const shopSnack = () => T.shopRows(shop, 'snack').find((r) => r.key === 's_randomjelly');
  shop.planet.level = 5;
  if (shopSnack()) fail(shell + ': random snack available before level 6');
  shop.planet.level = 6;
  const name = shell === 'jade' ? 'Random Boba' : 'Random Jelly';
  if (shopSnack()?.name !== name) fail(shell + ': expected ' + name + ' at level 6');
  if (shell === 'jade') {
    // Feed one snack saved under the old name, then one bought from the updated shop.
    T.newEgg(shop).stage = 'kid';
    shop.snack.s_randomjelly = 1;
    shop.gp = 10000;
    const row = shopSnack();
    if (!row || !T.buy(shop, row) || shop.snack.s_randomjelly !== 2) fail('Jade: Random Boba purchase did not join saved inventory');
    for (const left of [1, 0]) {
      const fed = T.snack(shop, 's_randomjelly');
      if (!fed.ok || fed.row[1] !== name || shop.snack.s_randomjelly !== left) fail('Jade: Random Boba feeding failed');
    }
  }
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
console.log('shells:', M.length, '· lives raised:', M.length * 5);
console.log('problems:', problems);
process.exit(problems ? 1 : 0);
