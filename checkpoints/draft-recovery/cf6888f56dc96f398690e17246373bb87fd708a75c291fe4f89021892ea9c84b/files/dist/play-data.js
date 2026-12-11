'use strict';

const PLAY_BOOKS = {
  base: 'https://tamagotchi-official.com/manual/toy/paradise/paradise_web_manual_IS_EN.pdf?20250725142947',
  jade: 'https://tamagotchi-official.com/manual/toy/paradise/paradise_web_manual_jadeforest_IS_EN.pdf',
  late: 'https://tamagotchi-official.com/manual/toy/paradise/paradise_web_manual_tropics_glacier_IS_EN.pdf',
  neon: 'https://tamagotchi-official.com/manual/toy/paradise/paradise_web_manual_neonplanets_IS_EN.pdf',
  companion: 'https://tamagotchi-official.com/manual/toy/paradise/paradise_web_manual_mylab_IS_EN.pdf',
};

const PLAY_MENUS = {
  base: { tama: ['flags', 'ufos', 'arrows', 'walking'], lab: ['milk', 'vitamin', 'meals', 'poo', 'dust', 'meteor'] },
  jade: { tama: ['matching', 'flags', 'ufos', 'walking'], lab: ['milk', 'vitamin', 'meals', 'poo', 'cloud', 'meteor'] },
  late: {
    tama: ['matching', 'flags', 'catch', 'shirotamas'],
    lab: ['milk', 'vitamin', 'fish', 'fruit', 'cloud', 'meteor', 'curling'],
    link: ['shooting', 'hockey'],
  },
  neon: {
    tama: ['ufos', 'arrows', 'catch', 'shirotamas'],
    lab: ['milk', 'escape', 'poo', 'donuts', 'jump', 'concert', 'photo'],
    link: ['shooting', 'hockey'],
  },
};

// Printed pages in Bandai’s English manuals. Each game guide opens at its own instructions.
const GAME_MANUAL_PAGES = {
  base: { tama: 16, milk: 20, vitamin: 20, lab: 21 },
  jade: { tama: 15, milk: 19, vitamin: 19, lab: 20 },
  late: { tama: 16, milk: 20, vitamin: 20, lab: 21, link: 13 },
  neon: { tama: 18, milk: 22, escape: 22, lab: 23, link: 14 },
  companion: { room: 9, jobs: 20, fieldwork: 11, playdate: 29 },
};

const PLAY_GROUPS = {
  tama: ['Tama Play', 'Zoom to Tama, open Play, and choose a game while your Tama is awake. These games refill Happiness.'],
  lab: [
    'Lab games',
    'Hold the zoom dial and choose Mini Games. Earn Gotchi Points to spend in the shop. More choices open as your level rises.',
  ],
  link: [
    'Link games',
    'On both compatible shells, open Connection › Mini Games and choose the same game. Dock the shells, press B to start, and keep them together during play.',
  ],
  companion: ['My Lab', 'On the separate My Lab Tamagotchi, open the door in your Room for Fieldwork or Part-Time Job.'],
};
const PLAY_GAMES = {
  flags: [
    'Flags',
    'Wait for the flags to settle, then copy them. A quick movement can be a feint.',
    'Press A for the white flag on the left, B for the red flag on the right, or A and B together for both. Keep both buttons released when both flags stay down.',
  ],
  ufos: [
    '3 UFOs',
    'Follow the UFO that picks up your Tama through the shuffle. Find it three times.',
    'Press A to move the selection and B to confirm. Follow the ship’s final position from left to right.',
  ],
  matching: [
    'Matching',
    'Your Tama chooses a card. Pick the other card showing the same picture when the two turn over. Play three rounds.',
    'Press A to move between the remaining cards and B to choose.',
  ],
  arrows: [
    'Arrows',
    'Guess which way your Tama will turn. Your number on the results screen counts successful guesses.',
    'A guesses left. B guesses right.',
  ],
  walking: [
    'Walking',
    'Guide your Tama along the scrolling trail to reach the treasure.',
    'Rotate the zoom dial to steer around ghosts and obstacles.',
  ],
  catch: ['Catch', 'Watch the moving marker while you play catch with your Tama.', 'Press B when the marker reaches the target.'],
  shirotamas: ['Shirotamas', 'Find Shirotamas on the scrolling path and steer clear of ghosts.', 'Rotate the dial to guide your Tama.'],
  milk: [
    'Feeding Baby Milk',
    'Spot the crying baby and bring the bottle to it before time runs out.',
    'Press A to move the bottle and B to feed.',
  ],
  vitamin: [
    'Delivering Vitamin',
    'Guide the vitamin to the goal. Time each jump to clear the obstacles.',
    'A jumps left and B jumps right. The dial also steers the jumps.',
  ],
  meals: [
    'Matching Meals',
    'Remember the dishes under the covers, then uncover matching pairs.',
    'Press A or turn the dial to move the fork. Press B or the dial to select a plate.',
  ],
  poo: [
    'Catching Poo',
    'Guide the Shirotama into the path of each piece of poo. Neon’s English manual calls this game Cleaning and shows a poo icon.',
    'Press A to move up and B to move down. You can also turn the dial.',
  ],
  dust: [
    'Cleaning Dust',
    'Vacuum the dust to uncover the trapped characters. Each rescue counts toward your rank.',
    'Press A to move left and B to move right, or steer with the dial.',
  ],
  meteor: [
    'Punching Meteorite',
    'Watch the three lanes and punch as a meteorite reaches striking distance.',
    'A punches left, B punches the middle and C punches right.',
  ],
  cloud: [
    'Cloudy Coin Collection',
    'Ride the cloud to collect coins, adjusting your height as they approach.',
    'Hold A to rise and release A to drop.',
  ],
  fish: [
    'Fish Matching',
    'Uncover the shells in pairs and remember where each fish appears.',
    'Press A or turn the dial to move. Press B or the dial to open a shell.',
  ],
  fruit: [
    'Fruit Gathering',
    'Move the Shirotama into the path of the fruit.',
    'Press A to move up and B to move down. The dial also moves the Shirotama.',
  ],
  curling: [
    'Curling',
    'Use the yellow stone to knock red stones into the ice blocks.',
    'Steer left with A and right with B, or turn the dial.',
  ],
  escape: ['Flee Blackholetchi', 'Build up enough power to escape Blackholetchi’s pull.', 'Tap A repeatedly to charge power.'],
  donuts: [
    'Donut-Munching Kuchipatchi',
    'Catch the falling donuts in the cup to feed Kuchipatchi.',
    'Move the cup left with A and right with B, or turn the dial.',
  ],
  jump: [
    'Bouncy Space Jump',
    'Land on stars and other objects as you climb. Aim for the next landing before you jump.',
    'Jump left with A and right with B, or turn the dial.',
  ],
  concert: [
    'Harmonious Concert',
    'Move the violin underneath the falling notes to play the music.',
    'A moves the violin left. B moves it right. The dial also works.',
  ],
  photo: [
    'Photo Match',
    'Reveal pictures two at a time and remember the location of each Tama.',
    'Press A or turn the dial to move, then B or the dial to turn over a picture.',
  ],
  shooting: [
    'Shooting',
    'One player aims horizontally and the other vertically. Meet at the same virus and fire.',
    'A moves left or down on your axis, C moves right or up, and B fires. You can also turn and press the dial.',
  ],
  hockey: [
    'Hockey',
    'Defend your goal and return the ball into your opponent’s goal.',
    'A moves left and C moves right. Press B just as the ball hits your UFO to smash. The dial can move and smash too.',
  ],
  room: [
    'Room games',
    'Invite a Garden Tama into your Room. Playing with it can earn a Treasure. Open Treasures on that Tama to see what it gave you.',
    'Select the visiting Tama, open Play and choose one of three activities.',
  ],
  jobs: [
    'Part-time jobs',
    'Earn Gotchi Points by helping at the lab. Use the points at the Room computer’s shop.',
    'Choose Part-Time Job from the Room door.',
  ],
  fieldwork: [
    'Fieldwork',
    'Collect ingredients in Egg Hunt, then bring three foods on a Tamagotchi Search. The field, foods and trip performance affect who you meet.',
    'Choose Fieldwork from the Room door.',
  ],
  playdate: [
    'My Lab playdate',
    'Invite a Garden Tama to meet a Paradise Tama. A successful adult playdate can lead to a new egg.',
    'Choose Connection › Playdate on both devices. Pick a Garden Tama on My Lab. Dock the devices and press B. After the countdown, repeat the lit buttons on My Lab. Press together any two that lit up together.',
  ],
};
const COMPANION_GAMES = ['room', 'jobs', 'fieldwork', 'playdate'];
const COMPANION_DETAIL = {
  room: [
    ['Hide & Seek', 'Look for Tamas in three hiding places. Pick a place with A and confirm with B.'],
    ['Pet', 'Move right with B. Switch to A at the edge of your Tama and alternate directions to keep petting.'],
    ['What’s Up?', 'Listen behind the curtain, pick a feeling with A and confirm with B. The game can enable sound for this activity.'],
  ],
  jobs: [
    ['Dig for Fossils', 'Move Onsenmoguratchi with A and B to collect fossils underground.'],
    ['Food Factory', 'Press A or B when burnt food is directly above the mechanical arm.'],
    ['Charge UFO', 'Alternate A and B quickly to run and fill the charge gauge.'],
    [
      'Organize Documents',
      'Use the pictures on the spines to order the books. A chooses a place and B swaps adjacent books. Correctly placed books glow.',
    ],
    ['Clean Items', 'Move the sponge with A and B. Alternate both buttons when a tool reaches the middle.'],
    ['Watch Hanatchi', 'Find the Hanatchi that looks different. Move the cursor with A and confirm with B.'],
  ],
  fieldwork: [
    ['Fluffy Catch', 'Hold A to float up and release it to descend toward the eggs.'],
    ['Egg Tree', 'Hold A or B to move the pad left or right. Keep the jumping Shirotamas on it.'],
    ['Egg Well', 'Match the A, B or simultaneous A+B prompts to keep the dance going.'],
    ['Build a Bridge', 'Stop each moving bubble with A or B. Line up neighboring bubbles to reach the eggs.'],
    ['Search by land', 'In Land, Tropical and Tamagotchi Planet, jump rocks with A or B.'],
    ['Search through clouds', 'In Water, Forest and Ice, press A and B to dodge thunderclouds.'],
    [
      'Search by air',
      'In Sky and Cosmic Planet, steer with A and B to catch donuts before the energy gauge empties. A Dododo Ticket skips the travel game.',
    ],
  ],
};

const FLAG_FEINTS = {
  A: ['Left'],
  B: ['Left', 'Right'],
  C: ['Left', 'Right', 'Both', 'Right'],
  D: ['Left', 'Right', 'Both', 'Right', 'Left'],
};
const FLAG_SETS = [
  ['AL', 'BR', 'DL', 'CR', 'BN', 'CL', 'DL', 'BN', 'AR', 'BT'],
  ['AR', 'CT', 'AL', 'DR', 'CT', 'AN', 'DR', 'AL', 'BT', 'CN'],
  ['AR', 'BL', 'CT', 'BL', 'DN', 'AT', 'BR', 'AT', 'DN', 'BN'],
];
const FLAG_ACTIONS = { L: 'Left · A', R: 'Right · B', T: 'Both · A + B', N: 'Neither · wait' };
const UFO_PATTERNS = ['MRR', 'RML', 'MRM', 'LLL', 'MMR', 'LRR', 'LMM', 'LRM', 'LLL', 'LMM', 'LRR', 'RML', 'MRR', 'LLR', 'RML'];
// Each row contains the highlighted card (yellow), followed by its matching card (cyan).
const CARD_PATTERNS = ['ML', 'RL', 'LR', 'RL', 'MR', 'MR', 'RL', 'LR', 'RM', 'ML'];
const PLAY_POSITIONS = { L: 'Left', M: 'Middle', R: 'Right' };

const SCORE_GAMES = {
  milk: { unit: 'Feeds', cuts: [1, 8, 10], max: 10, tiers: ['0', '1–7', '8–9', '10'] },
  vitamin: { unit: 'Course completed (%)', cuts: [10, 61, 100], max: 100, tiers: ['Under 10%', '10–60%', '61–99%', '100% · goal'] },
  meals: { unit: 'Pairs', cuts: [1, 6, 7], max: 7, tiers: ['0', '1–5', '6', '7'] },
  poo: { unit: 'Pieces', cuts: [1, 16, 30], max: 30, tiers: ['0', '1–15', '16–29', '30'] },
  dust: { unit: 'Rescues', cuts: [1, 8, 10], max: 10, tiers: ['0', '1–7', '8–9', '10'] },
  meteor: { unit: 'Punches', cuts: [6, 20, 25], max: null, tiers: ['0–5', '6–19', '20–24', '25+'] },
};
const SCORE_REWARDS = { Easy: [10, 100, 100, 250], Normal: [10, 200, 300, 500], Hard: [10, 300, 450, 800] };
const DAY_WINDOWS = [
  {
    id: 'morning',
    title: 'Morning',
    hours: '6:00 AM – 9:59 AM',
    start: 360,
    end: 600,
    action: 'Wake your Tama early',
    detail: 'Open Tama view and use the wake-up prompt. If you leave your Tama asleep, it wakes at 10:00 AM.',
  },
  {
    id: 'day',
    title: 'Daytime',
    hours: '10:00 AM – 6:59 PM',
    start: 600,
    end: 1140,
    action: 'Your Tama wakes on its own',
    detail: 'This is the daytime care window. You can feed your Tama, play together and check its cells.',
  },
  {
    id: 'evening',
    title: 'Evening',
    hours: '7:00 PM – 9:59 PM',
    start: 1140,
    end: 1320,
    action: 'Choose an early bedtime',
    detail: 'Open Tama view and accept the sleep prompt when you want to put your Tama to bed. Automatic bedtime is 10:00 PM.',
  },
  {
    id: 'night',
    title: 'Night',
    hours: '10:00 PM – 5:59 AM',
    start: 1320,
    end: 360,
    action: 'Your Tama sleeps on its own',
    detail: 'The next optional wake-up begins at 6:00 AM on the device clock.',
  },
];
const TRAVEL_PAIRS = {
  sweet: ['Sweet Planet', ['Crepe Hat', 'Fruit Balloon'], ['Donutchi', 'Hotcaketchi']],
  relax: ['Relax Planet', ['Head Towel', 'Onsen Set'], ['Beartchi', 'Onsenmoguratchi']],
  foodie: ['Foodie Planet', ['Bento Beret', 'Big Rice Scoop'], ['Happyburgertchi', 'Pizalinatchi']],
  art: ['Art Planet', ['Artist Beret', 'Palette'], ['Crayontchi', 'Paintotchi']],
  ninja: ['Ninja Planet', ['Scroll', 'Shuriken'], ['Gozarutchi', 'Businosuketchi']],
  eco: ['Eco Planet', ['Electric Band', 'Watering Can'], ['Hatsudentchi', 'Zero-usatchi']],
  music: ['Music Planet', ['Keyboard Bow', 'Accordion'], ['Smartotchi', 'Pianitchi']],
  ice: ['Ice Planet', ['Snow Flake Tiara', 'Snow Flake Wand'], ['Nonopotchi', 'Yukipatchi']],
};
const ORIGINAL_TRIPS = ['sweet', 'relax', 'foodie', 'art', 'ninja', 'eco', 'music'];
// Where the English device's own item names differ from the chart's, from GMMan's item list read from the device's
// data (github.com/GMMan/tama-paradise-items-list). Saved checklists and simulator saves keep the chart's names.
const DEVICE_SOUVENIRS = {
  'Fruit Balloon': 'Fruit Balloons',
  'Head Towel': 'Turban',
  'Onsen Set': 'Hot Spring Set',
  'Big Rice Scoop': 'Big Rice Paddle',
  'Electric Band': 'Light Bulb Headband',
  'Keyboard Bow': 'Keyboard Ribbon',
  'Devil Horn Headband': 'Monster Horns',
  'Angel’s welcome hat': 'Ascension Hat',
};
const DEVICE_ITEMS_URL = 'https://github.com/GMMan/tama-paradise-items-list';
// Who first worked out the data behind a game's guide. The guide shows it in its own tables and words; the illustrated
// sheets stay with the people who made them (the guide does not keep copies).
const PLAY_CREDITS = {
  matching: 'Card cycle and rewards first shared by Cyanic.',
  flags: 'Round sets and rewards first shared by Cyanic.',
  ufos: 'Runs and rewards first shared by Cyanic.',
  'minigame-ranks': 'Thresholds from Neo_Mametchi’s Lab game chart, made with the Tamagotchi Collectors contributors.',
  'space-travel': 'Destinations, souvenirs and visitors from Neo_Mametchi’s travel chart, made with the Tamagotchi Collectors contributors.',
};

TRAVEL_PAIRS.monster = ['Monster Planet', ['Devil Horn Headband', 'Trident'], ['Deviltchi', 'Devilgotchi Bird (Debirudori)']];
TRAVEL_PAIRS.angel = ['Angel Planet', ['Angel’s welcome hat', 'Holy Bell'], ['Kuriten', 'Pukuten']];
const TRAVEL_LEVELS = {
  base: { sweet: 6, relax: 6, foodie: 7, art: 8, ninja: 9, eco: 10, music: 10 },
  jade: { sweet: 3, relax: 3, foodie: 4, art: 5, ice: 6, eco: 7, music: 7 },
  late: { sweet: 3, relax: 3, foodie: 4, monster: 5, ice: 6, angel: 7, music: 7 },
};
const GAME_UNLOCKS = {
  base: { 1: ['milk', 'dust', 'meteor'], 4: ['vitamin', 'meals', 'poo'] },
  jade: { 1: ['milk', 'cloud', 'meteor'], 4: ['vitamin', 'meals', 'poo'] },
  late: { 1: ['milk', 'fruit', 'meteor', 'curling'], 4: ['vitamin', 'fish', 'cloud'] },
};
