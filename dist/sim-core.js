'use strict';
// Shell simulators: the rules. No drawing here.
// Loaded only when a simulator is opened, after sim-data.js and sim-art.js and before sim.js.
//
// Growth, food cells, care levels, unlocks, missions, minigame patterns and sleep times are read from
// the guide's own data (ATLAS, FOOD_CELLS, TIERS, PLANET_STEPS, MISSIONS, PLAY_MENUS, DAY_WINDOWS, NEEDS),
// so a correction to the guide corrects the simulators too. Numbers the guide cannot source (how fast a
// Baby, Kid or Young without a reported rate gets hungry, how often a Tama poops, how long until it looks
// dirty) are stand-ins, kept together in TUNE below and listed as such on the simulator's "About" fold.
// Snack and toy prices are the device's, with their sources beside each table.
const TSIM = (() => {
  const SAVE_KEY = 'paradise-sim-v1';
  const MAX = 20; // the Happy gauge has 20 steps, and a saved game keeps both gauges out of 20
  // Hunger is six rice balls. The device's status screen shows them (Bandai's manual, p. 18:
  // https://tamagotchi-official.com/manual/toy/paradise/paradise_web_manual_IS_EN.pdf#page=18), and the Paradise
  // Complete Guide's food list counts in them: milk, pellets and every ingredient fill one, a cooked meal fills all
  // six (https://tamapara-wiki.com/ごはんリスト/, the おなかup column). A character's Hunger time in the guide is the
  // time one rice ball lasts. A saved game still keeps Hunger out of 20, as it always has, so it moves in sixths:
  // 0, 3, 7, 10, 13, 17, 20.
  const BALLS = 6;
  const riceBalls = (t) => Math.max(0, Math.min(BALLS, Math.round((t.hunger * BALLS) / MAX)));
  const setRiceBalls = (t, n) => (t.hunger = Math.round((Math.max(0, Math.min(BALLS, n)) * MAX) / BALLS));
  const MIN = 60000;
  const TUNE = {
    hatch: 2, // minutes from egg to Baby
    cell: 15, // a Baby gains one field cell every 15 minutes awake (guide)
    babyAuto: 210, // a Baby with four matching cells evolves by itself after about 3.5 hours (guide: 3 to 4)
    bb: 240, // four hours as a Baby with no four matching cells makes Bbmarutchi (guide)
    kid: 26 * 60, // guide: about 26 hours
    young: 24 * 60, // guide: about 24 hours
    call: 15, // an empty gauge ignored for 15 minutes is a care mistake (guide)
    drain: { baby: [7, 10], kid: [35, 45], young: [45, 55], adult: [60, 60] }, // minutes per step when the guide has no rate for this character
    poop: { baby: 35, kid: 90, young: 120, adult: 180, bb: 180 },
    dark: 60, // poop turns dark after about an hour (guide)
    darkSick: 6, // six dark poops make a Tama sick (guide)
    sickDeath: 5, // five illnesses in one stage (guide)
    starve: 24 * 60, // an empty Hunger gauge for this many waking minutes ends the Tama's life (stand-in)
    mash: 8, // presses to chase the Grim Gotchi away
    germs: 5, // germs in an illness, as in Bandai's capture of the screen; one press knocks one away (stand-in)
    dirt: 24 * 60, // minutes without a wash before a Tama looks dirty. The manual says they become dirty, not when (stand-in)
    neonTravel: 3, // simulator threshold for Sweet Planet; Bandai confirms the destination but gives no unlock level
    foodPoint: 5, // five food points make one cell (guide)
    foodCells: 4, // a Tama carries four food cells at most, and a fifth takes the oldest one's place (Tamagotchi Wiki; TamaVault)
    kidMove: 60, // waking minutes a Kid spends in another field before it becomes that field's Kid (Tamagotchi Wiki, Tama Field: an hour)
    kidMixed: 4 * 60, // a Kid still between two fields this long after it was due to grow becomes Bbmarutchi (Tamagotchi Wiki)
    eatenFuel: 50, // biofuel a Tama eaten on a playdate comes home with: a large part of a tank (Tamagotchi Wiki, Poo). The number is a stand-in.
    labToyPrice: 150, // simulator price for downloaded toys; the manual shows one example rather than a full price list
  };
  // Which firmware collection, and which family of the guide's Play data, each shell uses.
  const SHELLS = {
    pink: { fw: 'water', family: 'base' },
    blue: { fw: 'water', family: 'base' },
    purple: { fw: 'water', family: 'base' },
    jade: { fw: 'jade', family: 'jade' },
    orange: { fw: 'tropical', family: 'late' },
    white: { fw: 'tropical', family: 'late' },
    neon: { fw: 'neon', family: 'neon' },
  };
  // A Tama that dies at 30 or older leaves a shining star, and a later Tama near death is saved once.
  // Bandai describes this in its notices of a fault on these shells: Pink, Blue, Purple and Jade in the US,
  // with Orange and White added in Japan. Neither notice covers Neon, so its simulator has no rescue.
  // https://tamagotchi-official.com/us/series/paradise/news/01_1496/
  // https://tamagotchi-official.com/jp/news/01_1496/
  const STAR_RESCUE = ['pink', 'blue', 'purple', 'jade', 'orange', 'white'];
  const STAGES = ['egg', 'baby', 'kid', 'young', 'adult'];
  const stageNo = (st) => (st === 'bb' ? 4 : STAGES.indexOf(st));

  /* ---------- Shop ---------- */
  // key, name, price, Happy, planet level, effect.
  // Prices are the device's own, from GMMan's item list (https://github.com/GMMan/tama-paradise-items-list). Happy and
  // the effects are the Paradise Complete Guide's snack list (https://tamapara-wiki.com/おやつリスト/, ごきげんup and
  // 特殊効果): Large Soft Serve brings "lots of poop", Sparkling Drink "may sparkle", and the pink, sky blue and
  // purple juices are pastel. Donut, Pudding and Cake need a Shop Code on the device; the simulator stocks them.
  const SNACKS = [
    ['jelly', 'Jelly Stick', 0, 1, 0],
    ['s_donut', 'Donut', 200, 10, 1],
    ['s_pudding', 'Pudding', 200, 10, 1],
    ['s_cake', 'Cake', 300, 10, 1],
    ['j_vivid', 'Be Vivid Juice', 3000, 1, 6, 'hue:300'],
    ['j_pastel', 'Be Pastel Juice', 3000, 1, 6, 'hue:0:pastel'],
    ['s_love', 'Love-Love Ice Cream', 3000, 5, 6, 'love'],
    ['s_randomjelly', 'Random Jelly', 3000, 5, 6, 'random'],
    ['s_popcorn', 'Cheerful Popcorn', 3000, 5, 7, 'vitamin'],
    // Happy Pancakes: +20 Happy (the Complete Guide's ハッピー状態, "a Happy state"), from Level 7 (Paradise Tools).
    ['s_pancake', 'Happy Pancakes', 3000, 20, 7, 'full'],
    ['j_red', 'Be Red Juice', 5000, 1, 8, 'hue:350'],
    ['j_blue', 'Be Blue Juice', 5000, 1, 8, 'hue:220'],
    ['j_green', 'Be Green Juice', 5000, 1, 8, 'hue:120'],
    ['s_softserve', 'Large Soft Serve', 3000, 5, 8, 'poop'],
    ['s_tea', 'Sleepy Herbal Tea', 3000, 20, 8, 'nap'],
    ['j_pink', 'Be Pink Juice', 5000, 1, 9, 'hue:320:pastel'],
    ['j_sky', 'Be Sky Blue Juice', 5000, 1, 9, 'hue:195:pastel'],
    ['j_purple', 'Be Purple Juice', 5000, 1, 9, 'hue:270:pastel'],
    ['s_cotton', 'Dancing Cotton Candy', 3000, 5, 9, 'dance'],
    ['s_soda', 'Sparkling Drink', 3000, 5, 9, 'sparkle'],
  ];
  // Paradise Tools' separate shell tables. Keep the original inventory keys when a shell changes
  // the label so saved food and shop purchases still stack. Neon's snack ladder remains unconfirmed.
  const laterNames = { s_randomjelly: 'Random Boba', j_green: 'Be Dark Green Juice' };
  const jadeSnacks = SNACKS.map(([key, name, ...rest]) => [key, laterNames[key] || name, ...rest]);
  const lateSnackLevels = { 6: 3, 7: 4, 8: 5, 9: 6 };
  // Orange Tropics and White Glacier add two colour drinks at Level 5 (Paradise Tools; the Complete Guide's わくせいレベル5):
  // Sunsun Orange turns the Tama orange and White Slushy turns it white. Prices are GMMan's. Hue 360 is the white dye.
  const lateOnlySnacks = [
    ['j_orange', 'Sunsun Orange', 3000, 1, 5, 'hue:30'],
    ['j_white', 'White Slushy', 3000, 1, 5, 'hue:360'],
  ];
  const lateSnacks = jadeSnacks
    .map(([key, name, price, happy, level, ...effect]) => [key, name, price, happy, lateSnackLevels[level] ?? level, ...effect])
    .concat(lateOnlySnacks)
    .sort((a, b) => a[4] - b[4]); // a stable sort: each level's snacks stay in the shop's order
  const lateShell = (s) => SHELLS[s.shell].family === 'late';
  const snacksFor = (s) => lateShell(s) ? lateSnacks : s.shell === 'jade' ? jadeSnacks : SNACKS;
  const cookingLevel = (s) => lateShell(s) ? 3 : 5;
  const EXPANSION_PRICE = 10000;
  // Field expansion: Bandai's FAQ names Orange Tropics, White Glacier "or later"; the Neon manual (p. 25) shows the
  // 10,000 G Cosmic expansion and TamaVault puts it at Level 10.
  const canExpand = (s) => lateShell(s) || s.shell === 'neon';
  // Outside toys in each shell's Lab Shop: key, name, price, field spots (1 small, 2 large), day group, the shells
  // that stock it (b Pink, Blue and Purple; j Jade; l Orange and White; n Neon) and the planet level it appears at.
  // Names, prices, sizes (SmallOutsideToy or LargeOutsideToy) and day groups: GMMan's item list read from the firmware
  // (https://github.com/GMMan/tama-paradise-items-list). Which shell stocks which toy, and the five that wait for
  // level 3: the Tamagotchi Wiki's Paradise item list (https://tamagotchi.fandom.com/wiki/Tamagotchi_Paradise/Item_list),
  // read through search results because the page turns away automated readers; recheck it in a browser.
  // Neon also sells toys of its own whose prices and sizes have no source yet; they are not stocked here.
  // Toys sold only through shop codes stay out of this shop (the guide keeps its Shop-code list empty); the old
  // simulator's piano is kept so a save that owns one can still place it.
  // prettier-ignore
  const TOYS = [
    ['toy_tramp', 'Trampoline', 1500, 2, 1, 'bjln', 2], ['toy_ballpit', 'Ball Pit', 1400, 2, 1, 'bjln', 3],
    ['toy_boxing', 'Boxing Ring', 2600, 2, 1, 'bjln', 2], ['toy_wheel', 'Exercise Wheel', 1200, 1, 1, 'bjln', 2],
    ['toy_hurdle', 'Hurdle', 800, 1, 1, 'bj', 2], ['toy_punchbag', 'Punching Bag', 1000, 1, 1, 'bjln', 2],
    ['toy_punchmachine', 'Punching Machine', 390, 1, 1, 'bj', 2], ['toy_ramen', 'Ramen Bowl', 300, 1, 1, 'jln', 2],
    ['toy_bigball', 'Ball', 1800, 2, 1, 'ln', 2], ['toy_vines', 'Swinging Vines', 1300, 1, 1, 'ln', 2],
    ['toy_skate', 'Skateboard', 1080, 1, 1, 'ln', 2],
    ['toy_pool', 'Pool', 1300, 2, 2, 'bj', 2], ['toy_mat', 'Mat', 1000, 2, 2, 'bj', 2],
    ['toy_ball', 'Balance Ball', 200, 1, 2, 'bj', 2], ['toy_parasol', 'Parasol', 700, 1, 2, 'bj', 2],
    ['toy_ring', 'Swim Ring', 500, 1, 2, 'bj', 2], ['toy_blanket', 'Blanket', 200, 1, 2, 'bjln', 2],
    ['toy_cattoy', 'Cat Toy', 220, 1, 2, 'bj', 2], ['toy_bridge', 'Bridge', 2000, 2, 2, 'jln', 2],
    ['toy_stage', 'Stage', 2000, 2, 2, 'ln', 2], ['toy_banana', 'Banana Tree', 877, 1, 2, 'ln', 2],
    ['toy_campfire', 'Campfire', 550, 1, 2, 'ln', 2], ['toy_tpool', 'Tropical Pool', 2060, 2, 2, 'ln', 2],
    ['toy_tparasol', 'Tropical Parasol', 700, 1, 2, 'ln', 2], ['toy_flamingo', 'Flamingo Swim Ring', 600, 1, 2, 'ln', 2],
    ['toy_house', 'Big House', 2000, 2, 3, 'bj', 2], ['toy_ferris', 'Ferris Wheel', 2000, 2, 3, 'bj', 3],
    ['toy_bigcushion', 'Big Cushion', 1300, 2, 3, 'bj', 2], ['toy_horse', 'Rocking Horse', 400, 1, 3, 'bjln', 2],
    ['toy_balloon', 'Balloons', 800, 1, 3, 'bjln', 2], ['toy_mirror', 'Mirror', 360, 1, 3, 'bj', 2],
    ['toy_bear', 'Plush', 500, 1, 3, 'bjln', 2], ['toy_gong', 'Gong', 600, 1, 3, 'jln', 2],
    ['toy_rink', 'Ice Skating Rink', 2000, 2, 3, 'ln', 2], ['toy_icecastle', 'Ice Castle', 4600, 2, 3, 'ln', 2],
    ['toy_iceferris', 'Icy Ferris Wheel', 2000, 2, 3, 'ln', 3], ['toy_bigbed', 'Big Bed', 1300, 2, 3, 'ln', 2],
    ['toy_sandbox', 'Sandbox', 1400, 2, 4, 'bjln', 2], ['toy_junglegym', 'Jungle Gym', 1600, 2, 4, 'bjln', 2],
    ['toy_pot', 'Pot', 2000, 1, 4, 'bj', 2], ['toy_tire', 'Hanging Tire', 900, 1, 4, 'bjln', 2],
    ['toy_stump', 'Tree Stump', 300, 1, 4, 'bjln', 2], ['toy_flowerpot', 'Flower Pot', 700, 1, 4, 'bj', 2],
    ['toy_cones', 'Safety Cones', 880, 1, 4, 'bjln', 2], ['toy_steamer', 'Bamboo Steamer', 1600, 2, 4, 'jln', 2],
    ['toy_snowman', 'Snowman Kit', 1400, 1, 4, 'ln', 2], ['toy_shavedice', 'Shaved Ice Object', 800, 1, 4, 'ln', 2],
    ['toy_hotspring', 'Hot Spring', 1126, 2, 5, 'bjln', 2], ['toy_carousel', 'Merry-Go-Round', 2000, 2, 5, 'bj', 3],
    ['toy_drum', 'Drum', 600, 1, 5, 'bj', 2], ['toy_cushion', 'Cushion', 600, 1, 5, 'bj', 2],
    ['toy_strawhouse', 'Straw House', 500, 1, 5, 'bjln', 2], ['toy_aquarium', 'Aquarium', 500, 1, 5, 'bj', 2],
    ['toy_hammock', 'Hammock', 800, 1, 5, 'bjln', 2], ['toy_lotus', 'Lotus Cushion', 500, 1, 5, 'jln', 2],
    ['toy_igloo', 'Igloo', 1100, 2, 5, 'ln', 2], ['toy_icyhole', 'Icy Hole', 2140, 1, 5, 'ln', 2],
    ['toy_tcarousel', 'Tropical Merry-Go-Round', 2000, 2, 5, 'ln', 3], ['toy_chillydrum', 'Chilly Drum', 500, 1, 5, 'ln', 2],
    ['toy_piano', 'Toy Piano', 300, 1, 0, '', 2],
  ];
  const LINE = { base: 'b', jade: 'j', late: 'l', neon: 'n' };
  const toyRow = (key) => TOYS.find((r) => r[0] === key);
  // Field spots a toy takes. A My Lab toy sent to the shell is small.
  const toySize = (key) => (toyRow(key) || [])[3] || 1;
  const toysFor = (s) => TOYS.filter((r) => r[5].includes(LINE[SHELLS[s.shell].family]));
  // Where each toy stands in a field: one entry per spot, a toy's key or null. A large toy sits on the left spot of a
  // pair (0-1, 2-3, and on an expanded field 4-5, 6-7) and leaves the right one empty, as the device lets large toys
  // take only the two left-most or the two right-most spots of a row. An older save listed its toys in a row with no
  // gaps: each keeps its place where it still fits, and one that no longer fits is put away (still owned).
  function toyLayout(s, fid) {
    const slots = capacity(s, fid),
      old = (s.placed[fid] || []).filter((key, i, a) => key && a.indexOf(key) === i),
      out = Array(slots).fill(null),
      taken = Array(slots).fill(false),
      fits = (i, n) => i + n <= slots && (n === 1 || i % 2 === 0) && !taken[i] && (n === 1 || !taken[i + 1]);
    const was = s.placed[fid] || [];
    const keep = (key, i) => {
      const n = toySize(key);
      out[i] = key;
      taken[i] = true;
      if (n === 2) taken[i + 1] = true;
    };
    const later = [];
    for (const key of old) {
      const i = was.indexOf(key);
      if (fits(i, toySize(key))) keep(key, i);
      else later.push(key);
    }
    for (const key of later) {
      const n = toySize(key);
      for (let i = 0; i < slots; i++) if (fits(i, n)) { keep(key, i); break; }
    }
    return out;
  }
  // Free spots for a toy of size n: the spots where it could stand.
  const toyFree = (s, fid, n) => {
    const at = toyLayout(s, fid),
      taken = at.map(() => false);
    at.forEach((key, i) => { if (key) { taken[i] = true; if (toySize(key) === 2) taken[i + 1] = true; } });
    return at.map((_, i) => i).filter((i) => i + n <= at.length && (n === 1 || i % 2 === 0) && !taken[i] && (n === 1 || !taken[i + 1]));
  };
  function placeToy(s, fid, key, i) {
    if (!s.toys.includes(key)) return false;
    const n = toySize(key);
    s.placed[fid] = toyLayout(s, fid);
    if (s.placed[fid].includes(key) || !toyFree(s, fid, n).includes(i)) return false;
    s.placed[fid][i] = key;
    return true;
  }
  function removeToy(s, fid, key) {
    s.placed[fid] = toyLayout(s, fid);
    const i = s.placed[fid].indexOf(key);
    if (i < 0) return false;
    s.placed[fid][i] = null;
    return true;
  }
  const HUNT_SITES = ['volcano', 'spring'];

  /* ---------- Saved games (one per shell, in this browser) ---------- */
  function readStore(text) {
    let raw;
    try { raw = JSON.parse(text); } catch { /* an unreadable save starts fresh */ }
    const defaults = { speed: 1, sitter: true, hint: true, tip: true };
    if (raw?.v === 1 && raw.shells && typeof raw.shells === 'object') {
      return { ...raw, set: { ...defaults, ...raw.set }, gifts: raw.gifts || {} };
    }
    return { v: 1, shells: {}, set: defaults, lab: null, gifts: {} };
  }
  let stored = null, store = readStore(null);
  try {
    stored = localStorage.getItem(SAVE_KEY);
    store = readStore(stored);
  } catch {
    stored = null;
  }
  // Each shell, the Lab, the delivery queue for each shell and each preference can change independently.
  // Compare against the last storage value we saw. Keep live object references for unaffected games.
  function refresh() {
    const text = localStorage.getItem(SAVE_KEY);
    if (text === stored) return;
    const previous = readStore(stored), latest = readStore(text);
    for (const group of ['shells', 'gifts', 'set']) {
      const before = previous[group], after = latest[group];
      for (const key of new Set([...Object.keys(before), ...Object.keys(after)])) {
        if (JSON.stringify(before[key]) === JSON.stringify(after[key])) continue;
        if (Object.hasOwn(after, key)) store[group][key] = after[key];
        else delete store[group][key];
      }
    }
    if (JSON.stringify(previous.lab) !== JSON.stringify(latest.lab)) store.lab = latest.lab;
    stored = text;
  }
  function refreshSaved() {
    try { refresh(); } catch { /* storage can be blocked: keep playing in memory */ }
  }
  globalThis.addEventListener?.('storage', (event) => {
    if (event.key === SAVE_KEY || event.key === null) refreshSaved();
  });
  function saveNow() {
    try {
      refresh();
      const text = JSON.stringify(store);
      if (text !== stored) localStorage.setItem(SAVE_KEY, text);
      stored = text;
    } catch {
      /* storage full or blocked: the game still plays, it just is not kept */
    }
  }
  // Tabs share one backup key. Serialize the read, merge and write so two renderer processes
  // saving different shells at the same instant cannot each publish the earlier snapshot.
  let pendingSave = null;
  function save() {
    if (!globalThis.navigator?.locks) return saveNow();
    if (!pendingSave) {
      pendingSave = navigator.locks.request(SAVE_KEY, () => {
        pendingSave = null;
        saveNow();
      }).catch(() => {
        pendingSave = null;
        saveNow();
      });
    }
    return pendingSave;
  }
  // A closing page may have no more tasks in which to acquire the lock.
  globalThis.addEventListener?.('pagehide', () => { if (pendingSave) saveNow(); });
  function fresh(shell) {
    const m = modelsById[shell];
    return {
      shell,
      clock: Date.now(),
      seen: Date.now(),
      boot: 0,
      planet: { name: '', level: 0, kid: false, young: false, adults: 0, gens: 1, switched: false },
      gp: 300,
      fuel: 0,
      fields: [m.start],
      expanded: [],
      field: m.start,
      food: {},
      snack: {},
      toys: [],
      labShop: {}, // latest downloadable design per My Lab pattern
      placed: {},
      tama: null,
      poops: [],
      released: {},
      stars: [],
      log: [],
      trips: [],
      souvenirs: [],
      huntDay: '',
      huntFree: 0,
      miss: {},
      done: {},
      sets: { foods: [], recipes: [], kinds: {}, colors: [] },
      ufo: 0,
      flag: 0,
      card: 0,
      notes: [],
      peach: 0,
      friends: {}, // hearts with another shell's Tama after a playdate: shell to { uid: theirs, me: ours, lv: 1 to 4 }
    };
  }
  const newUid = () => Math.random().toString(36).slice(2, 10);
  // A saved game from an earlier version of the simulators gains whatever has been added since.
  const game = (shell) => {
    refreshSaved();
    const s = store.shells[shell];
    if (!s) return null;
    const d = fresh(shell);
    for (const k of Object.keys(d)) if (s[k] === undefined) s[k] = d[k];
    // A Tama saved before Hunger moved in rice balls is rounded to the nearest one.
    if (s.tama && typeof s.tama.hunger === 'number') setRiceBalls(s.tama, riceBalls(s.tama));
    // A Tama saved before it could look dirty starts out clean.
    if (s.tama && typeof s.tama.washAt !== 'number') s.tama.washAt = s.clock;
    // The pink, sky blue and purple juices are pastel. A colour they gave before that was known counts as the same one.
    const soft = { 320: 1, 195: 1, 270: 1 };
    if (s.tama && soft[s.tama.hue]) s.tama.pastel = true;
    if (s.sets && Array.isArray(s.sets.colors)) s.sets.colors = [...new Set(s.sets.colors.map((k) => (soft[k.slice(1)] && k[0] === 'h' ? 'p' + k.slice(1) : k)))];
    // A Tama saved before food cells were kept in the order they were earned gets its cells from its food points,
    // and one saved before playdates kept hearts gets the mark a playdate knows it by.
    if (s.tama && !Array.isArray(s.tama.icons)) s.tama.icons = iconsFromPoints(s.tama);
    if (s.tama && !s.tama.uid) s.tama.uid = newUid();
    // Before December 11, 2026 an adult could walk into another field. It lives in the field it was raised in.
    if (s.tama && STAYS.includes(s.tama.stage) && s.fields.includes(s.tama.field) && s.field !== s.tama.field) s.field = s.tama.field;
    return s;
  };
  function start(shell) {
    store.shells[shell] = fresh(shell);
    save();
    return store.shells[shell];
  }
  function wipe(shell) {
    delete store.shells[shell];
    save();
  }

  /* ---------- Clock ---------- */
  const dayMin = (ms) => {
    const d = new Date(ms);
    return d.getHours() * 60 + d.getMinutes();
  };
  const dayKeyOf = (ms) => {
    const d = new Date(ms);
    return d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate();
  };
  // 0 day, 1 sunset, 2 night: which background the screen shows.
  const light = (ms) => {
    const m = dayMin(ms);
    return m >= 360 && m < 1020 ? 0 : m >= 1020 && m < 1140 ? 1 : 2;
  };
  const windowOf = (ms) => {
    const m = dayMin(ms);
    return DAY_WINDOWS.find((w) => (w.start < w.end ? m >= w.start && m < w.end : m >= w.start || m < w.end)) || DAY_WINDOWS[1];
  };
  const saleToday = (ms) => {
    const d = new Date(ms).getDate();
    return [5, 15, 25].includes(d) ? 'food' : [10, 20, 30].includes(d) ? 'toys' : '';
  };
  const starNightAt = (ms) => new Date(ms).getDate() % 7 === 0 && light(ms) === 2;

  /* ---------- A new Tama ---------- */
  function newEgg(s, genes = {}) {
    s.tama = {
      id: ATLAS.baby,
      uid: newUid(), // stays the same until the next egg: a playdate knows a Tama by it
      stage: 'egg',
      field: s.field,
      born: s.clock,
      since: s.clock,
      hunger: 7, // two rice balls
      happy: 5,
      hAcc: 0,
      pAcc: 0,
      cAcc: 0,
      cells: {}, // field cells gathered as a Baby
      pts: [0, 0, 0], // food points per food cell of its own field
      fpt: {}, // food points for another field's food cells: "field:cell" to points
      icons: [], // the food cells it carries, oldest first: "field:cell"
      rice: 0,
      sun: 0,
      mistakes: 0,
      sick: 0,
      ill: 0, // 0 well, otherwise the clock time it fell ill
      vitamin: false,
      call: { hunger: 0, happy: 0 }, // 0 none, >0 calling since, -1 already counted
      empty: 0,
      asleep: false,
      up: 0,
      nap: 0,
      poopAt: s.clock + TUNE.poop.baby * MIN,
      washAt: s.clock, // when it was last clean
      squat: 0,
      ready: '',
      fullH: 0,
      fullP: 0,
      linked: [],
      eyes: genes.eyes || '',
      hue: genes.hue || 0,
      pastel: !!genes.pastel,
      love: false,
      dying: '',
      branch: -1,
      gen: s.planet.gens,
    };
    s.poops = s.poops.filter((p) => p.field !== s.field || !p.dark);
    return s.tama;
  }

  /* ---------- Growth ---------- */
  const fieldData = (fid) => ATLAS.fields[fid];
  // A Young, an adult and Bbmarutchi live in the field they were raised in and cannot move (Bandai's manual, Fields:
  // "Young and Adult Tamagotchi characters can't move"). An egg, a Baby or a Kid goes where its owner goes.
  // Owners report that the device still lets its owner visit another field while a grown Tama waits at home
  // (https://www.reddit.com/r/tamagotchi/comments/1m16t1f/moving_fields_paradise/). That visit is not simulated:
  // the owner asked that an adult cannot change field (December 10, 2026), so Fields refuses.
  const STAYS = ['young', 'adult', 'bb'];

  /* ---------- Food cells ---------- */
  // A Kid's food decides its Young. Each food adds points to a hidden counter for its kind, and five points add one
  // food cell of that kind. A Tama carries four food cells at most: a fifth takes the place of the oldest. The kind
  // with the most cells when the Kid grows up decides the Young; none, or a tie, gives the field's fourth Young.
  // (Tamagotchi Wiki, Paradise character list, Young Stage: https://tamagotchi.fandom.com/wiki/Tamagotchi_Paradise/Character_list;
  // TamaVault's food guide: https://tamavault.com/paradise/food-guide/.) A food from another field of the shell adds
  // its own kind of cell too, and that kind cannot decide the Young: whether the device shows such a cell is this
  // simulator's reading of "removes every food cell tied to the previous field" (TamaVault, food cells).
  const cellKey = (fid, i) => fid + ':' + i;
  // The cells of a Tama saved before they were kept in the order they were earned: at most four, with the same kind
  // in the lead (or the same tie) as its points gave it.
  function iconsFromPoints(t) {
    const had = (t.pts || []).map((p) => Math.floor(p / TUNE.foodPoint)),
      top = Math.max(0, ...had);
    if (!top) return [];
    const lead = had.filter((n) => n === top).length,
      most = Math.min(top, Math.floor(TUNE.foodCells / lead)),
      keep = had.map((n) => (n === top ? most : 0));
    let room = TUNE.foodCells - most * lead;
    had.forEach((n, i) => {
      if (n === top) return;
      keep[i] = Math.max(0, Math.min(n, most - 1, room));
      room -= keep[i];
    });
    // The leading kind last, so that it is the newest.
    return keep
      .map((n, i) => [n, i])
      .sort((a, b) => a[0] - b[0])
      .flatMap(([n, i]) => Array(n).fill(cellKey(t.field, i)));
  }
  const foodIcons = (t) => (Array.isArray(t.icons) ? t.icons : iconsFromPoints(t));
  function clearFood(t) {
    t.pts = [0, 0, 0];
    t.fpt = {};
    t.icons = [];
  }
  // A Kid eats a food that belongs to a food cell. Returns what it did to that cell.
  function addFoodPoints(t, info) {
    if (!Array.isArray(t.icons)) t.icons = iconsFromPoints(t);
    const key = cellKey(info.field, info.cell),
      own = info.field === t.field,
      was = own ? t.pts[info.cell] : (t.fpt ||= {})[key] || 0,
      now = was + info.points,
      gained = Math.floor(now / TUNE.foodPoint) - Math.floor(was / TUNE.foodPoint);
    if (own) t.pts[info.cell] = now;
    else t.fpt[key] = now;
    for (let k = 0; k < gained; k++) t.icons.push(key);
    while (t.icons.length > TUNE.foodCells) t.icons.shift();
    return { key, name: FOOD_CELLS[info.field][info.cell].cell, points: now, gained, own };
  }
  function youngBranch(t) {
    const count = {};
    for (const key of foodIcons(t)) count[key] = (count[key] || 0) + 1;
    const top = Math.max(0, ...Object.values(count)),
      lead = Object.keys(count).filter((key) => count[key] === top);
    if (top < 1 || lead.length !== 1) return 3;
    const [fid, i] = lead[0].split(':');
    return fid === t.field ? Number(i) : 3;
  }
  function adultFor(s, t) {
    const f = fieldData(t.field),
      b = f.branches[t.branch < 0 ? 3 : t.branch];
    const special = ATLAS.specials.find((sp) => sp.field === t.field && sp.model === modelsById[s.shell].name && sp.branches.includes(b.id));
    if (special && new Set(t.linked).size >= 2) return special.id;
    return b.adults[predictedTier(t.mistakes, t.fullH, t.fullP)];
  }
  // What the Tama is heading for, for the status screen.
  function heading(s) {
    const t = s.tama;
    if (!t) return '';
    if (t.stage === 'baby') return t.ready ? fieldData(t.ready).kid : '';
    if (t.stage === 'kid') return fieldData(t.field).branches[youngBranch(t)].id;
    if (t.stage === 'young') return adultFor(s, t);
    return '';
  }
  function note(s, kind, data) {
    s.notes.push(Object.assign({ kind, at: s.clock }, data || {}));
    if (s.notes.length > 12) s.notes.shift();
  }
  function logChar(s, id) {
    if (!s.log.includes(id)) s.log.push(id);
  }
  function evolve(s, to, extra) {
    const t = s.tama,
      from = t.id;
    t.id = to;
    t.since = s.clock;
    t.sick = 0;
    t.hAcc = t.pAcc = 0;
    Object.assign(t, extra);
    t.poopAt = s.clock + (TUNE.poop[t.stage] || 180) * MIN * 0.5;
    s.huntFree = 1; // a fresh Egg Hunt comes with every evolution (guide)
    logChar(s, to);
    if (t.hue || t.pastel) addSet(s, 'colors', (t.pastel ? 'p' : 'h') + t.hue);
    else addSet(s, 'colors', 'original');
    if (t.stage === 'kid') s.planet.kid = true;
    if (t.stage === 'young') s.planet.young = true;
    if (t.stage === 'adult' || t.stage === 'bb') {
      s.planet.adults++;
      if (t.stage === 'adult') {
        const k = (s.sets.kinds[t.field] = s.sets.kinds[t.field] || []);
        if (!k.includes(to)) k.push(to);
      }
    }
    levelUp(s);
    note(s, 'evolve', { from, to });
    checkMissions(s);
  }
  function grow(s) {
    const t = s.tama,
      age = (s.clock - t.since) / MIN;
    if (t.asleep) return;
    if (t.stage === 'baby') {
      // A Baby's clock only runs while it is awake.
      if (t.ready && t.up >= TUNE.babyAuto) hatchKid(s);
      else if (!t.ready && t.up >= TUNE.bb) evolve(s, ATLAS.bb, { stage: 'bb' });
    } else if (t.stage === 'kid' && age >= TUNE.kid) {
      if (s.field !== t.field) {
        // Away from its own field, a Kid waits to grow up until it has settled there (an hour at most) or gone
        // home: the wait is this simulator's reading. One kept between fields for four more hours becomes
        // Bbmarutchi instead (Tamagotchi Wiki, Tama Field: a Kid whose field cells are still mixed four hours
        // past the usual Kid stage).
        if (age < TUNE.kid + TUNE.kidMixed) return;
        // Bbmarutchi keeps the mixed field cells that made it, and lives where it stands.
        const mixed = {};
        for (const fid of fieldCells(t)) mixed[fid] = (mixed[fid] || 0) + 1;
        if (Object.keys(mixed).length < 2) ((mixed[t.field] = 3), (mixed[s.field] = 1));
        t.cells = mixed;
        t.field = s.field;
        delete t.move;
        return evolve(s, ATLAS.bb, { stage: 'bb' });
      }
      const b = youngBranch(t);
      delete t.move;
      evolve(s, fieldData(t.field).branches[b].id, { stage: 'young', branch: b, fullH: 0, fullP: 0 });
    } else if (t.stage === 'young' && age >= TUNE.young) evolve(s, adultFor(s, t), { stage: 'adult' });
  }
  // A Kid moved to another field keeps its character at first. After an hour there without a break it becomes that
  // field's Kid: its four field cells turn into that field's, and its food cells are cleared. Going to any other field
  // starts the hour again. The change is quiet: no animation, and the screen does not turn on. (Tamagotchi Wiki, Tama
  // Field, Influence on Growth, https://tamagotchi.fandom.com/wiki/Tama_Field, and the Paradise character list,
  // Young Stage. Owners in the Reddit thread linked at STAYS report the same: after some time in a field a Kid
  // becomes that field's Kid.)
  // How the cells look on the way, and that going home ends the change at once, are this simulator's reading.
  function kidMove(s) {
    const t = s.tama;
    if (s.field === t.field) {
      if (t.move) delete t.move;
      return;
    }
    if (!t.move || t.move.field !== s.field) t.move = { field: s.field, mins: 0 };
    if (++t.move.mins < TUNE.kidMove) return;
    const from = t.id;
    t.field = s.field;
    t.id = fieldData(s.field).kid;
    delete t.move;
    clearFood(t);
    logChar(s, t.id);
    note(s, 'moved', { from, to: t.id });
  }
  // The four field cells a Kid shows: its own field's, with one of the new field's for every 15 minutes of a move.
  function fieldCells(t) {
    const n = t.stage === 'kid' && t.move ? Math.min(3, Math.floor(t.move.mins / TUNE.cell)) : 0;
    return [...Array(4 - n).fill(t.field), ...Array(n).fill(t.move && t.move.field)];
  }
  // The player presses the evolve mark in Cell view (or the Baby's time runs out).
  function hatchKid(s) {
    const t = s.tama;
    if (!t || t.stage !== 'baby' || !t.ready) return false;
    // The four matching cells earned this offer, even if the Baby has since visited another habitat.
    s.field = t.ready;
    evolve(s, fieldData(t.ready).kid, { stage: 'kid', field: t.ready, pts: [0, 0, 0], fpt: {}, icons: [], mistakes: 0, ready: '' });
    return true;
  }

  /* ---------- Planet level and unlocks ---------- */
  function levelUp(s, newGeneration = false) {
    const p = s.planet;
    const steps = [true, p.kid, p.young, p.adults >= 1, p.gens >= 2, p.switched];
    if (!lateShell(s)) steps.push(p.adults >= 2, p.adults >= 3, p.adults >= 4, p.adults >= 5, p.adults >= 6);
    let lv = 0;
    while (steps[lv + 1]) lv++;
    // On Orange and White, a generation started *after* each goal opens earns one level.
    // Reaching adulthood, starting generations before switching fields, or loading a save cannot skip a goal.
    if (lateShell(s) && p.level >= 5 && newGeneration) lv = Math.min(10, p.level + 1);
    if (lv > p.level) {
      p.level = lv;
      note(s, 'level', { level: lv });
    }
    const order = modelsById[s.shell].fields;
    if (p.level >= 4 && !s.fields.includes(order[1])) s.fields.push(order[1]);
    if (p.level >= 6 && !s.fields.includes(order[2])) s.fields.push(order[2]);
  }
  const hunters = (s) => (s.planet.level >= 10 ? 4 : s.planet.level >= 6 ? 3 : 2);
  const capacity = (s, fid = s.field) => canExpand(s) && (s.expanded || []).includes(fid) ? 8 : 4;
  function expandField(s, fid) {
    if (!canExpand(s) || s.planet.level < 10 || !s.fields.includes(fid) || capacity(s, fid) === 8 || s.gp < EXPANSION_PRICE) return false;
    s.gp -= EXPANSION_PRICE;
    (s.expanded ||= []).push(fid);
    return true;
  }
  const difficulty = (s) => (s.planet.level >= 9 ? 'Hard' : s.planet.level >= 6 ? 'Normal' : 'Easy');
  const playList = (s) => PLAY_MENUS[SHELLS[s.shell].family];

  /* ---------- Missions ---------- */
  function addSet(s, name, value) {
    if (!s.sets[name].includes(value)) s.sets[name].push(value);
  }
  const bump = (s, id, n = 1) => {
    s.miss[id] = (s.miss[id] || 0) + n;
    checkMissions(s);
  };
  function missionValue(s, row) {
    const id = row[0];
    if (id === 'hunt-food') return s.sets.foods.length;
    if (id === 'chef') return s.sets.recipes.length;
    if (id === 'colors') return s.sets.colors.length;
    if (id === 'planets') return s.trips.length;
    if (id.startsWith('field-')) return (s.sets.kinds[modelsById[s.shell].fields[row[4]]] || []).length;
    return s.miss[id] || 0;
  }
  function checkMissions(s) {
    for (const row of MISSIONS) {
      if (s.done[row[0]]) continue;
      if (missionValue(s, row) >= Number(row[2].replace(/,/g, ''))) {
        s.done[row[0]] = true;
        s.gp += 1000;
        note(s, 'mission', { title: row[1] });
      }
    }
  }
  function earn(s, n) {
    s.gp += n;
    bump(s, 'points', n);
  }

  /* ---------- One minute of a Tama's life ---------- */
  const rates = (t) => NEEDS[t.id] || TUNE.drain[t.stage] || TUNE.drain.adult;
  function fallIll(s) {
    const t = s.tama;
    if (t.ill) return;
    if (t.vitamin) {
      t.vitamin = false; // a vitamin cell blocks one illness (guide)
      note(s, 'vitamin');
      return;
    }
    t.ill = s.clock;
    t.sick++;
    note(s, 'sick');
    if (t.sick >= TUNE.sickDeath) t.dying = 'Tama Sick';
  }
  function mistake(s) {
    const t = s.tama;
    if (t.stage === 'kid' || t.stage === 'young') t.mistakes = Math.min(6, t.mistakes + 1);
    t.slips = (t.slips || 0) + 1;
    note(s, 'mistake');
    // The first, fifth and seventh slip may bring illness: 35%, or 30% in Forest, Tropical and Ice (guide).
    if (t.slips % 2 && t.slips % 3 && Math.random() < (['forest', 'tropical', 'ice'].includes(t.field) ? 0.3 : 0.35)) fallIll(s);
  }
  function minute(s, cared) {
    s.clock += MIN;
    const t = s.tama;
    if (!t || t.stage === 'dead') return;
    if (t.stage === 'egg') {
      if ((s.clock - t.since) / MIN >= TUNE.hatch) {
        t.stage = 'baby';
        t.born = t.since = s.clock;
        logChar(s, t.id);
        note(s, 'hatch');
      }
      return;
    }
    const m = dayMin(s.clock);
    if (t.nap && s.clock >= t.nap) {
      t.nap = 0;
      t.asleep = false;
    }
    if (!t.asleep && (m >= 1320 || m < 360)) t.asleep = true;
    else if (t.asleep && !t.nap && m >= 600 && m < 1140) t.asleep = false;
    grow(s);
    if (t.asleep) return;
    t.up = (t.up || 0) + 1;
    // A Baby gathers the cell of the field it is in.
    if (t.stage === 'baby' && !t.ready && ++t.cAcc >= TUNE.cell) {
      t.cAcc = 0;
      t.cells[s.field] = (t.cells[s.field] || 0) + 1;
      if (t.cells[s.field] >= 4) {
        t.ready = s.field;
        note(s, 'ready');
      }
    }
    if (t.stage === 'kid') kidMove(s);
    // The Tama Sitter holds everything below while the page is closed.
    if (cared) return;
    const [hr, pr] = rates(t);
    if (++t.hAcc >= hr) ((t.hAcc = 0), setRiceBalls(t, riceBalls(t) - 1));
    if (++t.pAcc >= pr) ((t.pAcc = 0), (t.happy = Math.max(0, t.happy - 1)));
    for (const k of ['hunger', 'happy']) {
      if (t[k] > 0) t.call[k] = 0;
      else if (t.call[k] === 0) {
        t.call[k] = s.clock;
        note(s, 'call', { what: k });
      } else if (t.call[k] > 0 && (s.clock - t.call[k]) / MIN >= TUNE.call) {
        t.call[k] = -1;
        mistake(s);
      }
    }
    t.empty = t.hunger === 0 ? t.empty + 1 : 0;
    if (t.empty >= TUNE.starve && !t.dying) t.dying = 'Hunger';
    if (t.ill && t.ill > 0 && (s.clock - t.ill) / MIN >= TUNE.call && !t.illCounted) {
      t.illCounted = true;
      mistake(s);
    }
    // Poop: a short squat first (the moment mission 7 rewards), then it lands in the field.
    if (!t.squat && s.clock >= t.poopAt) {
      t.squat = s.clock;
      note(s, 'squat');
    }
    if (t.squat && s.clock - t.squat >= MIN) {
      t.squat = 0;
      const here = s.poops.filter((p) => p.field === s.field).length;
      for (let k = 0; k < (t.heap ? 3 : 1) && here + k < 9; k++)
        s.poops.push({ field: s.field, x: 0.12 + Math.random() * 0.76, y: 0.2 + Math.random() * 0.6, at: s.clock, dark: false });
      t.heap = false;
      t.poopAt = s.clock + (TUNE.poop[t.stage] || 180) * MIN * (0.75 + Math.random() * 0.5);
      note(s, 'poop');
    }
    let dark = 0;
    for (const p of s.poops) {
      if (!p.dark && (s.clock - p.at) / MIN >= TUNE.dark) p.dark = true;
      if (p.dark) dark++;
    }
    if (dark >= TUNE.darkSick && !t.ill && !t.darkHit) {
      t.darkHit = true;
      fallIll(s);
    }
    if (dark < TUNE.darkSick) t.darkHit = false;
    // A star from a Tama that died at 30 or older saves this one once (STAR_RESCUE). One rescue per star,
    // the star chosen and the restored gauges are simulator approximations: Bandai describes none of them.
    // Stars in older saves have no rescueUsed and count as unused.
    if (t.dying && STAR_RESCUE.includes(s.shell)) {
      const star = s.stars.find((entry) => entry.age >= 30 && !entry.rescueUsed);
      if (star) {
        star.rescueUsed = true;
        rescue(s);
        note(s, 'star-rescue', { id: star.id });
      }
    }
    // Left alone at death's door, the Tama goes after half an hour.
    if (t.dying && !t.dyingAt) t.dyingAt = s.clock;
    if (t.dying && (s.clock - t.dyingAt) / MIN >= 30) die(s);
  }
  function die(s) {
    const t = s.tama;
    if (!t || t.stage === 'dead') return;
    const age = Math.floor((s.clock - t.born) / (1440 * MIN));
    s.stars.push({ id: t.id, age, cause: t.dying || 'Hunger', smile: age >= 30 });
    if (s.stars.length > 12) s.stars.shift();
    t.stage = 'dead';
    t.dying = '';
    note(s, 'death');
  }
  // Chasing the Grim Gotchi away gives the Tama another chance.
  function rescue(s) {
    const t = s.tama;
    t.dying = '';
    t.dyingAt = 0;
    t.sick = Math.max(0, TUNE.sickDeath - 2);
    t.empty = 0;
    if (riceBalls(t) < 1) setRiceBalls(t, 1);
  }
  // Run the clock forward. "cared" is the Tama Sitter: time passes, needs wait.
  function advance(s, minutes, cared) {
    for (let i = 0; i < minutes; i++) minute(s, cared);
  }
  const returnNews = new Set(['away', 'evolve', 'moved', 'death', 'level', 'star-rescue']);
  const reportOnReturn = (event) => returnNews.has(event.kind);
  // Catch up when a simulator opens or its tab returns to the foreground.
  function wakeUp(s) {
    const now = Date.now(),
      away = Math.max(0, Math.min(now - s.seen, 14 * 1440 * MIN));
    const mins = Math.floor(away / MIN);
    const before = s.tama ? s.tama.id : '';
    const news = s.notes.filter(reportOnReturn);
    s.notes = [];
    // Collect each minute's milestones before the twelve-note buffer fills with ordinary care calls.
    for (let i = 0; i < mins; i++) {
      minute(s, store.set.sitter);
      for (const event of s.notes) if (reportOnReturn(event)) news.push(event);
      s.notes.length = 0;
    }
    if (s.boot >= 2 && mins >= 30) note(s, 'away', { mins, sitter: store.set.sitter, changed: !!s.tama && s.tama.id !== before });
    // At real-time speed the device clock simply shows the time of day.
    if (store.set.speed === 1 && now > s.clock) s.clock = now;
    s.seen = now;
    levelUp(s);
    s.notes = news.concat(s.notes);
  }

  /* ---------- Care ---------- */
  const alive = (s) => !!s.tama && !['egg', 'dead'].includes(s.tama.stage);
  const awake = (s) => alive(s) && !s.tama.asleep;
  function foodInfo(s, key) {
    // hunger: rice balls filled. Milk, pellets and ingredients fill one and a cooked meal six (the Paradise Complete
    // Guide's food list). The neutral shop meals are not in that list: three is this simulator's stand-in.
    if (key === 'milk') return { key, name: 'Baby Milk', hunger: 1, points: 0, cell: -1 };
    if (key === 'pellets') return { key, name: fieldPellets(s.field), hunger: 1, points: 0, cell: -1 };
    // A snack on the device (see snack below). It is still kept with the food in a saved game.
    if (key === 'peach') return { key, name: 'Golden Peach', hunger: 0, points: 0, cell: -1, peach: true };
    const shop = SHOP_FOOD.find((r) => r[0] === key);
    if (shop) return { key, name: shop[1], hunger: 3, points: 0, cell: -1, price: shop[2] };
    // One ingredient can belong to more than one field: Neon's New Tamagotchi planet shares ten with Land, Water and
    // Sky. Look in the Tama's own field first, then the field on screen, then the shell's other fields, so its food
    // counts toward the right cell.
    const order = [s.tama && s.tama.field, s.field, ...modelsById[s.shell].fields, ...Object.keys(FOOD_CELLS)].filter((f, i, all) => f && FOOD_CELLS[f] && all.indexOf(f) === i);
    for (const fid of order)
      for (let i = 0; i < FOOD_CELLS[fid].length; i++) {
        const it = FOOD_CELLS[fid][i].items.find((x) => String(x.id) === String(key));
        if (it)
          return {
            key: String(it.id),
            name: it.name,
            hunger: it.type === 'Prepared meal' ? BALLS : 1,
            points: it.points,
            cell: i,
            field: fid,
            price: it.price,
            recipe: it.recipe,
            hunt: it.hunt,
          };
      }
    return null;
  }
  const fieldPellets = (fid) => (fid === 'tama' ? 'Cereal' : 'Pellets');
  // Neutral shop meals: they fill Hunger and add no food-cell points. Names follow the sprites; prices are stand-ins.
  const SHOP_FOOD = [
    ['f_sandwich', 'Sandwich', 100, 1074],
    ['f_ramen', 'Ramen', 150, 1081],
    ['f_spaghetti', 'Spaghetti', 160, 1076],
    ['f_curry', 'Curry Rice', 180, 1084],
    ['f_sushi', 'Sushi', 200, 1078],
    ['f_burger', 'Hamburger', 200, 1079],
  ];
  function fill(s, k, n) {
    const t = s.tama,
      was = t[k];
    // n is rice balls for Hunger and steps of 20 for Happy.
    if (k === 'hunger') setRiceBalls(t, riceBalls(t) + n);
    else t[k] = Math.min(MAX, t[k] + n);
    if (t[k] > 0 && t.call[k]) t.call[k] = 0;
    // A gauge filled to the top earns a rice ball (Hunger) or a sun (Happy): the device counts six of each.
    if (t[k] === MAX && was < MAX) {
      if (k === 'hunger') {
        t.rice = Math.min(6, t.rice + 1);
        if (t.stage === 'young') t.fullH = Math.min(6, t.fullH + 1);
      } else {
        t.sun = Math.min(6, t.sun + 1);
        if (t.stage === 'young') t.fullP = Math.min(6, t.fullP + 1);
      }
      return true;
    }
    return false;
  }
  function feed(s, key) {
    const t = s.tama,
      info = foodInfo(s, key);
    // A sleeping Tama can be fed, and it sleeps on (the owner's instruction, December 10, 2026).
    if (!info || !alive(s)) return { ok: false, why: 'gone' };
    // A Baby drinks Baby Milk and nothing else, and the bottle is for Babies only (the owner's own device, Dec 8, 2026).
    if ((t.stage === 'baby') !== (key === 'milk')) return { ok: false, why: t.stage === 'baby' ? 'baby' : 'grown' };
    if (key === 'peach') {
      const res = snack(s, key);
      return res.ok ? { ok: true, info, full: false } : res;
    }
    if (t.hunger >= MAX) return { ok: false, why: 'full' };
    if (key !== 'pellets' && key !== 'milk') {
      if (!(s.food[key] > 0)) return { ok: false, why: 'none' };
      s.food[key]--;
    }
    const full = fill(s, 'hunger', info.hunger);
    // Only a Kid's food makes food cells, and only food of this shell's own fields has a cell here.
    const cell = info.cell >= 0 && t.stage === 'kid' && modelsById[s.shell].fields.includes(info.field) ? addFoodPoints(t, info) : null;
    bump(s, 'fed-food');
    return { ok: true, info, full, cell };
  }
  // The Golden Peach is a snack that takes one care mistake away and leaves Happy alone. Bandai's research note 17:
  // eating it clears the haze from a Tama cell at once. Yuu's report: "unlike ordinary snacks, it is not an item for
  // raising Happy". The Paradise Complete Guide's snack list and Paradise Tools both give it Happy +20; the simulators
  // do not follow that reading (the owner's instruction, December 10, 2026), and the guide's care sheet shows both.
  // A saved game keeps peaches with the food, as before.
  const PEACH = ['peach', 'Golden Peach', 0, 0, 0, 'peach'];
  function snack(s, key) {
    const t = s.tama,
      row = key === 'peach' ? PEACH : snacksFor(s).find((r) => r[0] === key);
    if (!row || !alive(s)) return { ok: false, why: 'gone' };
    const slept = t.asleep; // a sleeping Tama eats its snack and sleeps on
    if (key === 'peach') {
      if (!(s.food.peach > 0)) return { ok: false, why: 'none' };
      s.food.peach--;
    } else if (key !== 'jelly') {
      if (!(s.snack[key] > 0)) return { ok: false, why: 'none' };
      s.snack[key]--;
    }
    let full = key === 'peach' ? false : fill(s, 'happy', row[3]),
      fx = row[5] || '';
    const forgave = fx === 'peach' && t.mistakes > 0; // whether there was a care mistake for the peach to take away
    if (fx === 'random') {
      // Random Boba (from Jade Forest on) gives the effect of Happy Pancakes, Love-Love Ice Cream or Cheerful Popcorn
      // (the guide). Random Jelly's list says only "a random effect": choosing among the other special snacks is a stand-in.
      const pool = SHELLS[s.shell].family === 'base' ? ['love', 'vitamin', 'nap', 'dance', 'poop', 'sparkle'] : ['full', 'love', 'vitamin'];
      fx = pool[Math.floor(Math.random() * pool.length)];
    }
    if (fx === 'full') full = fill(s, 'happy', MAX) || full;
    if (fx === 'peach' && t.mistakes > 0) t.mistakes--;
    if (fx === 'vitamin') t.vitamin = true;
    if (fx === 'love') t.love = true;
    if (fx === 'nap' && slept) fx = ''; // already asleep: the tea is only a treat
    if (fx === 'nap') ((t.asleep = true), (t.nap = s.clock + 30 * MIN));
    // "Lots of poop": the next one comes at once and is a heap of three (how many is a stand-in).
    if (fx === 'poop') ((t.heap = true), (t.poopAt = s.clock));
    // "May sparkle": for an hour of the Tama's time (how long is a stand-in).
    if (fx === 'sparkle') t.sparkle = s.clock + 60 * MIN;
    if (fx.startsWith('hue:')) {
      const [, hue, pastel] = fx.split(':');
      t.hue = Number(hue);
      t.pastel = !!pastel;
      addSet(s, 'colors', (t.pastel ? 'p' : 'h') + t.hue);
      checkMissions(s);
    }
    bump(s, 'fed-snacks');
    return { ok: true, row, full, fx, forgave };
  }
  // "Keep your Tamagotchi character's body clean. If you fail to do so, they will become dirty." (Bandai's manual,
  // Clean Tama.) Here it only changes how the Tama looks; what else it does on the device is not known.
  const dirty = (s) => {
    const t = s.tama;
    return !!t && !['egg', 'dead'].includes(t.stage) && s.clock - (t.washAt ?? s.clock) >= TUNE.dirt * MIN;
  };
  function bath(s) {
    if (!awake(s)) return false;
    s.tama.washAt = s.clock;
    fill(s, 'happy', 2);
    bump(s, 'cleaned');
    return true;
  }
  function played(s, happy, perfect) {
    const full = fill(s, 'happy', happy);
    if (perfect) bump(s, 'play');
    return full;
  }
  function cure(s) {
    const t = s.tama;
    if (!t || !t.ill) return false;
    t.ill = 0;
    t.illCounted = false;
    return true;
  }
  // Clean Poop at Field level. Fresh poop becomes travel biofuel; dark poop does not count (guide).
  function cleanPoop(s) {
    const here = s.poops.filter((p) => p.field === s.field);
    const t = s.tama;
    let quick = false;
    if (t && t.squat) {
      // Caught just before it poops: a Shirotama tidies up at once (mission 7).
      t.squat = 0;
      t.poopAt = s.clock + (TUNE.poop[t.stage] || 180) * MIN;
      quick = true;
      bump(s, 'poop-efficient');
      s.fuel = Math.min(100, s.fuel + 6);
      bump(s, 'poop-collected');
    }
    if (!here.length && !quick) return { n: 0, fresh: 0, quick };
    const fresh = here.filter((p) => !p.dark).length;
    s.poops = s.poops.filter((p) => p.field !== s.field);
    s.fuel = Math.min(100, s.fuel + fresh * 6);
    if (here.length) bump(s, 'clean-poop');
    if (fresh) bump(s, 'poop-collected', fresh);
    return { n: here.length, fresh, quick };
  }
  function sleepNow(s) {
    const t = s.tama,
      m = dayMin(s.clock);
    if (!awake(s) || m < 1140 || m >= 1320) return false;
    t.asleep = true;
    bump(s, 'sleep');
    return true;
  }
  function wakeNow(s) {
    const t = s.tama,
      m = dayMin(s.clock);
    if (!t || !t.asleep || t.nap || m < 360 || m >= 600) return false;
    t.asleep = false;
    bump(s, 'wake');
    return true;
  }
  // Fields, and Switch Planets on Neon. Bandai's manual (p. 15) lets the owner move from the current field to another
  // and adds that Young and adult characters cannot move; Neon's manual says the same of its planets (p. 12). So an
  // egg, a Baby or a Kid goes along, and with a Young, an adult or Bbmarutchi the switch is refused (STAYS above).
  function switchField(s, fid) {
    if (!s.fields.includes(fid) || fid === s.field) return false;
    const t = s.tama;
    if (s.shell === 'neon' && (!t || (t.stage !== 'baby' && t.stage !== 'kid'))) return false;
    if (t && STAYS.includes(t.stage)) return false;
    s.field = fid;
    s.planet.switched = true;
    if (t && (t.stage === 'egg' || t.stage === 'baby')) {
      t.field = fid;
      // A Baby's 15 minutes toward its next field cell start again (Tamagotchi Wiki, Tama Field: "This timer resets
      // upon switching to another field").
      t.cAcc = 0;
    } else if (t && t.stage === 'kid') {
      // The Kid keeps its character for now: see kidMove.
      if (fid === t.field) delete t.move;
      else t.move = { field: fid, mins: 0 };
    }
    levelUp(s);
    return true;
  }

  /* ---------- Egg Hunt ---------- */
  const canHunt = (s) => s.planet.level >= 1 && (s.huntFree > 0 || s.huntDay !== dayKeyOf(s.clock));
  function huntPool(s, site) {
    const rows = [];
    FOOD_CELLS[s.field].forEach((cell) => cell.items.forEach((it) => it.hunt && it.hunt.includes(site) && rows.push(it)));
    return rows;
  }
  // skill: 0 to 1, how well the player timed the send-off.
  function hunt(s, site, skill) {
    if (!canHunt(s)) return null;
    if (s.huntFree > 0) s.huntFree--;
    else s.huntDay = dayKeyOf(s.clock);
    const pool = huntPool(s, site);
    const n = Math.max(3, Math.min(9, Math.round(3 + hunters(s) * 0.8 + skill * 4 + Math.random() * 1.2)));
    const got = [];
    for (let i = 0; i < n; i++) {
      // One-point ingredients turn up more often than two-point ones.
      const ones = pool.filter((x) => x.points === 1),
        twos = pool.filter((x) => x.points !== 1);
      const from = ones.length && (Math.random() < 0.62 || !twos.length) ? ones : twos.length ? twos : pool;
      const it = from[Math.floor(Math.random() * from.length)];
      if (!it) break;
      got.push(String(it.id));
      s.food[it.id] = (s.food[it.id] || 0) + 1;
      addSet(s, 'foods', String(it.id));
    }
    let peach = false;
    if (n === 9) {
      bump(s, 'egg-hunt');
      // Only Orange Tropics and White Glacier can find a Golden Peach in a perfect Egg Hunt.
      if (SHELLS[s.shell].family === 'late' && Math.random() < 0.5) {
        peach = true;
        s.food.peach = (s.food.peach || 0) + 1;
      }
    }
    checkMissions(s);
    return { got, n, peach };
  }

  /* ---------- Shop and cooking ---------- */
  const priceOf = (s, price, kind) => (saleToday(s.clock) === kind ? Math.ceil(price / 2) : price);
  function shopRows(s, tab) {
    const lv = s.planet.level;
    if (tab === 'food') {
      const rows = SHOP_FOOD.map(([key, name, price]) => ({ key, name, price, kind: 'food' }));
      if (lv >= (lateShell(s) ? 3 : 6))
        for (const fid of s.fields)
          FOOD_CELLS[fid].forEach((cell) => cell.items.forEach((it) => it.price && rows.push({ key: String(it.id), name: it.name, price: it.price, kind: 'food' })));
      return rows;
    }
    if (tab === 'snack') return snacksFor(s).filter((r) => r[2] > 0 && lv >= r[4]).map(([key, name, price]) => ({ key, name, price, kind: 'snack' }));
    if (tab === 'toys') {
      const downloads = Object.values(s.labShop).map((key) => [key, key.split(':')[4], TUNE.labToyPrice, 1]);
      return [...toysFor(s).filter((r) => lv >= r[6]), ...downloads]
        .filter(([key]) => !s.toys.includes(key))
        .map(([key, name, price, spots]) => ({ key, name, price, spots, kind: 'toys' }));
    }
    return [];
  }
  function buy(s, row) {
    const price = priceOf(s, row.price, row.kind === 'toys' ? 'toys' : 'food');
    if (s.gp < price) return false;
    s.gp -= price;
    if (row.kind === 'food') s.food[row.key] = (s.food[row.key] || 0) + 1;
    else if (row.kind === 'snack') s.snack[row.key] = (s.snack[row.key] || 0) + 1;
    else s.toys.push(row.key);
    return true;
  }
  function recipes(s) {
    const rows = [];
    for (const fid of s.fields)
      FOOD_CELLS[fid].forEach((cell) =>
        cell.items.forEach(
          (it) =>
            it.recipe && rows.push({ key: String(it.id), name: it.name, from: String(it.recipe.ingredient), need: it.recipe.quantity, have: s.food[it.recipe.ingredient] || 0 }),
        ),
      );
    return rows;
  }
  function cook(s, row) {
    if (s.planet.level < cookingLevel(s) || (s.food[row.from] || 0) < row.need) return false;
    s.food[row.from] -= row.need;
    s.food[row.key] = (s.food[row.key] || 0) + 1;
    addSet(s, 'recipes', row.key);
    checkMissions(s);
    return true;
  }

  /* ---------- A new generation ---------- */
  // The adult moves into its own field. A full field makes room by dropping its earliest resident.
  function release(s) {
    const t = s.tama;
    if (!t || !['adult', 'bb'].includes(t.stage)) return false;
    const list = (s.released[t.field] = s.released[t.field] || []);
    list.push({ id: t.id, eyes: t.eyes, hue: t.hue, pastel: t.pastel });
    while (list.length > capacity(s, t.field)) list.shift();
    return true;
  }
  function nextEgg(s, genes) {
    release(s);
    s.planet.gens++;
    newEgg(s, genes);
    levelUp(s, true);
    checkMissions(s);
  }
  // Breeding: the baby takes the eye shape of one parent and the colour of one (guide). The body is decided afresh.
  function breed(s, partner) {
    const t = s.tama;
    if (!t || t.stage !== 'adult') return { ok: false, why: 'adult' };
    const chance = t.love ? 1 : 0.35 + (t.hunger / MAX) * 0.25 + (t.happy / MAX) * 0.25;
    if (Math.random() > chance) return { ok: false, why: 'shy' };
    const genes = {
      eyes: Math.random() < 0.5 ? t.eyes || t.id : partner.eyes || partner.id,
      hue: Math.random() < 0.5 ? t.hue : partner.hue || 0,
      pastel: Math.random() < 0.5 ? t.pastel : !!partner.pastel,
    };
    bump(s, 'breed');
    nextEgg(s, genes);
    return { ok: true, genes };
  }
  /* ---------- Playdates ---------- */
  // What a playdate does follows GMMan's notes from the firmware:
  // https://github.com/GMMan/tama-para-research/blob/master/gameplay/playdate.md
  //  - Two characters have a friendship level, shown as hearts. At a first meeting it comes from their species rank:
  //    0 from Baby to Young, 1 to 4 for adults ("with less care mistakes ranking higher"), 5 for a secret character.
  //    A rank 5 on either side starts at four hearts; otherwise a rank 0 on either side starts at one; otherwise it is
  //    four less the difference between the two ranks.
  //  - Eat: when either one's Hunger is not full and one is a predator and the other its prey, the predator eats.
  //  - Fight: when each of the two has Hunger of 2 or less, or Happy of 5 or less (not necessarily the same one).
  //    Hunger is out of 6 and Happy out of 20 there, as here.
  //  - Otherwise they play, and afterwards the friendship level rises by 1, by 2 if one side has the love status
  //    (Love-Love Ice Cream) and by 3 if both have, up to 4. A fight or a meal leaves it as it was.
  //  - After normal play, two adults at friendship level 4 are offered a family, unless one cannot breed (only
  //    Bbmarutchi), and both sides must accept.
  // The Tamagotchi Wiki's Connection section reads three points differently: a fight when *either* side has poor
  // gauges, a meal only when the predator's Hunger is 0 to 2, and no family at a first meeting
  // (https://tamagotchi.fandom.com/wiki/Tamagotchi_Paradise). The simulators follow the firmware notes and the
  // "About" fold says so.
  // Which characters are predators and which are prey: the "Predator or Prey?" column of the Tamagotchi Wiki's
  // Paradise character list, read December 10, 2026
  // (https://tamagotchi.fandom.com/wiki/Tamagotchi_Paradise/Character_list).
  // prettier-ignore
  const PREDATORS = ['gumax', 'sebiretchi', 'kujiratchi', 'sharktchi', 'eagletchi', 'kuchipatchi', 'tigaotchi', 'tarantytchi', 'crocotchi', 'kuikuitchi', 'polakumatchi', 'azaratchi', 'rakkotchi', 'kumarstchi'];
  // prettier-ignore
  const PREY = ['ratchi', 'potsunentchi', 'otototchi', 'kuraratchi', 'kabutotchi', 'tentotchi', 'peatchi', 'rushraditchi', 'namakemotchi', 'tropical-potsunentchi', 'ananatchi', 'hoppentchi', 'lemmingtchi', 'yukiusatchi', 'quepealetchi'];
  // An adult's rank is its place among its family's four adults: 4 for the one that needs perfect care, down to 1 for
  // the one that comes of six care mistakes or more. Bbmarutchi's rank is not in the notes: 1 is a stand-in.
  function speciesRank(t) {
    if (!t || !['adult', 'bb'].includes(t.stage)) return 0;
    if (t.stage === 'bb') return 1;
    if (ATLAS.specials.some((sp) => sp.id === t.id)) return 5;
    const home = fieldData(t.field),
      families = [home && home.branches[t.branch < 0 ? 3 : t.branch], ...(home ? home.branches : []), ...Object.values(ATLAS.fields).flatMap((f) => f.branches)];
    for (const family of families) {
      const tier = family ? family.adults.indexOf(t.id) : -1;
      if (tier >= 0) return 4 - tier;
    }
    return 1;
  }
  const firstHearts = (a, b) => (a === 5 || b === 5 ? 4 : a === 0 || b === 0 ? 1 : 4 - Math.abs(a - b));
  // The hearts between this shell's Tama and another shell's. They belong to the two characters: a new egg on
  // either side starts again. (On the devices each keeps its own record of the other, by device and character.)
  function hearts(s, other) {
    if (!alive(s) || !alive(other)) return 0;
    const first = firstHearts(speciesRank(s.tama), speciesRank(other.tama)),
      seen = (s.friends || {})[other.shell];
    return seen && seen.uid === other.tama.uid && seen.me === s.tama.uid ? Math.max(seen.lv, first) : first;
  }
  const met = (s, other) => {
    const seen = alive(s) && alive(other) && (s.friends || {})[other.shell];
    return !!seen && seen.uid === other.tama.uid && seen.me === s.tama.uid;
  };
  const canBreed = (t) => !!t && t.stage === 'adult';
  // One playdate, for both shells at once. Returns what happened: 'play', 'fight' or 'eat', the hearts before and
  // after, and whether the two may start a family.
  function playdate(s, other) {
    if (!awake(s) || !other || other.shell === s.shell || !alive(other)) return null;
    const a = s.tama,
      b = other.tama,
      before = hearts(s, other),
      hungry = riceBalls(a) < BALLS || riceBalls(b) < BALLS,
      low = (t) => riceBalls(t) <= 2 || t.happy <= 5,
      eater = PREDATORS.includes(a.id) && PREY.includes(b.id) ? s : PREDATORS.includes(b.id) && PREY.includes(a.id) ? other : null;
    const res = { kind: 'play', before, after: before, breed: false };
    if (hungry && eater) {
      // The Tamagotchi Wiki's Poo page (https://tamagotchi.fandom.com/wiki/Poo) says the prey "is not harmed by this
      // and will return home safely": a raincloud cleans it up and the biofuel fills by a large part. How large is a
      // stand-in, and that it is the eaten one's own tank is how that sentence reads.
      const eaten = eater === s ? other : s;
      res.kind = 'eat';
      res.eater = eater.shell;
      res.eaten = eaten.shell;
      eaten.fuel = Math.min(100, eaten.fuel + TUNE.eatenFuel);
      eaten.tama.washAt = eaten.clock;
    } else if (low(a) && low(b)) res.kind = 'fight';
    else {
      const love = (a.love ? 1 : 0) + (b.love ? 1 : 0);
      res.after = Math.min(4, before + 1 + love);
      // Asked "after normal play", with the hearts the two arrived with.
      res.breed = before >= 4 && canBreed(a) && canBreed(b);
      for (const side of [s, other]) fill(side, 'happy', 4);
    }
    for (const [mine, theirs] of [[s, other], [other, s]]) {
      (mine.friends ||= {})[theirs.shell] = { uid: theirs.tama.uid, me: mine.tama.uid, lv: res.after };
      // The other device's type is recorded after every playdate (the same notes): two different shells met during
      // Young open the way to the shell's secret adult.
      if (mine.tama.stage === 'young' && !mine.tama.linked.includes(theirs.shell)) mine.tama.linked.push(theirs.shell);
      bump(mine, 'connection');
    }
    return res;
  }
  // The baby of two Tamas takes the eye shape of one parent and the body colour of one (BEEP's breeding write-up:
  // https://www.beep-shop.com/tamagotchi/paradise_bleed/). Its body is decided afresh, by how it is raised.
  function mixGenes(a, b) {
    const eyes = Math.random() < 0.5 ? a : b,
      coat = Math.random() < 0.5 ? a : b;
    return { eyes: eyes.eyes || eyes.id, hue: coat.hue || 0, pastel: !!coat.pastel };
  }
  // Both owners said yes after a playdate at four hearts: both adults move into their own fields and each shell
  // gets an egg of the two. That each device gets one is this simulator's reading of the firmware notes, where both
  // sides must accept and both then play the breeding out, and of the Playdate entry in Bandai's manual (p. 13),
  // which lists a new member of the family among its outcomes.
  function breedTogether(s, other) {
    if (!s.tama || !other || !other.tama || !canBreed(s.tama) || !canBreed(other.tama)) return null;
    const a = { id: s.tama.id, eyes: s.tama.eyes, hue: s.tama.hue, pastel: s.tama.pastel },
      b = { id: other.tama.id, eyes: other.tama.eyes, hue: other.tama.hue, pastel: other.tama.pastel },
      genes = { [s.shell]: mixGenes(a, b), [other.shell]: mixGenes(b, a) };
    // The "Times you used Breed" mission is the Help menu's Breed; whether a family made on a playdate counts for it
    // is not known, so it is left alone.
    for (const side of [s, other]) nextEgg(side, genes[side.shell]);
    return genes;
  }
  function travel(s, trip) {
    if (s.fuel < 100) return false;
    s.fuel = 0;
    if (!s.trips.includes(trip)) s.trips.push(trip);
    const pair = s.shell === 'neon' ? ['Travel souvenir'] : TRAVEL_PAIRS[trip][1];
    const gift = pair.find((item) => !s.souvenirs.includes(item)) || pair[0];
    if (!s.souvenirs.includes(gift)) s.souvenirs.push(gift);
    checkMissions(s);
    return gift;
  }
  const tripList = (s) => {
    const fam = SHELLS[s.shell].family,
      levels = fam === 'neon' ? { sweet: TUNE.neonTravel } : TRAVEL_LEVELS[fam];
    return Object.keys(levels).map((id) => ({ id, name: TRAVEL_PAIRS[id][0], level: levels[id], open: s.planet.level >= levels[id] }));
  };
  // Items crafted in the My Lab simulator arrive here (one way, as on the devices).
  const giftPattern = (key) => key.split(':').slice(0, 3).join(':');
  function sendGift(shell, item) {
    refreshSaved();
    const pattern = giftPattern(item.key);
    const pending = (store.gifts[shell] || []).filter((gift) => giftPattern(gift.key) !== pattern);
    pending.push({ key: item.key, name: item.name });
    store.gifts[shell] = pending;
    save();
  }
  function collectGifts(s) {
    refreshSaved();
    const list = store.gifts[s.shell] || [];
    if (!list.length) return [];
    store.gifts[s.shell] = [];
    for (const gift of list) {
      // The pattern is shared by its different spray colours. A new download replaces that design
      // in the Shop and on toys already placed. This also handles toys acquired directly in older saves.
      const pattern = giftPattern(gift.key);
      s.labShop[pattern] = gift.key;
      const swap = (key) => (key && key.startsWith(pattern + ':') ? gift.key : key);
      s.toys = [...new Set(s.toys.map(swap))];
      // A placed toy keeps its spot; a second copy of the same design is put away.
      for (const field of Object.keys(s.placed)) s.placed[field] = s.placed[field].map(swap).map((key, i, a) => (key && a.indexOf(key) !== i ? null : key));
    }
    save(); // keep the catalogue, any placed recolours and the emptied delivery queue together
    return list;
  }

  return {
    MAX, BALLS, riceBalls, TUNE, SHELLS, STAR_RESCUE, SNACKS, snacksFor, TOYS, toyRow, toySize, toysFor, toyLayout, toyFree, placeToy, removeToy, SHOP_FOOD, HUNT_SITES, MIN, STAGES, stageNo,
    get store() { return store; },
    get pendingSave() { return pendingSave; },
    save, saveNow, refreshSaved, game, start, wipe, fresh, newEgg, wakeUp, advance, minute,
    dayMin, dayKeyOf, light, windowOf, saleToday, starNightAt,
    youngBranch, foodIcons, fieldCells, adultFor, heading, hatchKid, levelUp, hunters, capacity, expandField, canExpand, EXPANSION_PRICE, lateShell, cookingLevel, difficulty, playList,
    missionValue, checkMissions, bump, earn, addSet, note, logChar,
    awake, alive, foodInfo, fieldPellets, fill, feed, snack, bath, dirty, played, cure, cleanPoop, sleepNow, wakeNow, switchField,
    canHunt, huntPool, hunt, priceOf, shopRows, buy, recipes, cook, release, nextEgg, breed, playdate, hearts, met, speciesRank, firstHearts, breedTogether, PREDATORS, PREY, travel, tripList, sendGift, collectGifts, die, rescue, rates,
  }; // prettier-ignore
})();
