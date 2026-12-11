/* Fun zone extras: Which Tama are you? and a hidden parade. (The My Tama card has its own page: card.js.)
   Uses helpers from app.js, fun.js, arcade.js and journey.js. */

/* ---------- Which Tama are you? ---------- */
// Three questions that follow the real growth rules: field, dominant food, care level.
const YOU_CARE = ['Right on time', 'Pretty attentive', 'Easy-going', 'Free spirit'];
const YOU_STYLE = ['A devoted', 'An attentive', 'An easy-going', 'A free-spirited'];
const you = { field: null, branch: null, tier: null };
const youStep = () => (you.field === null ? 0 : you.branch === null ? 1 : you.tier === null ? 2 : 3);
function youBody() {
  const step = youStep();
  const dots =
    '<p class="you-steps" aria-hidden="true">' +
    [0, 1, 2].map((i) => '<i class="' + (i < step ? 'done' : i === step ? 'now' : '') + '"></i>').join('') +
    '</p>';
  if (step === 3) {
    const f = ATLAS.fields[you.field],
      b = f.branches[you.branch],
      id = b.adults[you.tier],
      name = nm(id),
      route = { kind: 'Adult', field: you.field, branch: you.branch, tier: you.tier };
    return (
      '<div class="arc you" data-game="you"><div class="quiz-stage revealed tinted" style="' +
      toneVars('tile', HABITATS[you.field].tone) +
      '"><span class="quiz-rays" aria-hidden="true"></span><img class="quiz-art" src="' +
      esc(ATLAS.names[id].img) +
      '" alt=""></div><p class="overline">You are</p><h3 class="you-name" tabindex="-1">' +
      esc(name) +
      '!</h3><p class="sheet-p">' +
      YOU_STYLE[you.tier] +
      ' soul from ' +
      (isPlanet(you.field) ? '' : 'the ') +
      esc(titleField(you.field)) +
      (/^No dominant/.test(b.food) ? ' who eats a bit of everything' : ' with a taste for ' + esc(b.food)) +
      '.</p>' + growthStrip(id, route) + '<p class="quiz-route">' +
      (disputed(b, you.tier) ? 'The care charts disagree on this result. Open the route to compare them.' : esc(routeLine(route))) +
      '</p><div class="match-bar">' +
      imgButton(id, you.field, you.branch, you.tier, 'How to raise ' + esc(name), 'primary') +
      action('arc-you-share', 'Share', 'bookmark') +
      action('arc-you-again', 'Start again', 'bookmark') +
      '</div>' +
      gameFoot() +
      '</div>'
    );
  }
  let question, options;
  if (step === 0) {
    question = 'Where would you make your home?';
    options = Object.keys(ATLAS.fields)
      .map((fid) =>
        packed(
          'arc-you-pick',
          'value',
          fid,
          '<b aria-hidden="true">' + HABITATS[fid].symbol + '︎</b><span>' + esc(HABITATS[fid].name) + '</span>',
          'you-option field',
        ),
      )
      .join('');
  } else if (step === 1) {
    question = 'What is on your plate?';
    options = ATLAS.fields[you.field].branches
      .map((b, i) => {
        const family = familyAt(you.field, i);
        const picture = family ? foodImage(family.icon) : ic('food');
        const title = family ? familyTitle(family) : 'No leading cell';
        const hint = family ? family.items.slice(0, 3).map((item) => item.name).join(', ') : 'Zero completed cells, or a tie for the lead';
        return packed('arc-you-pick', 'value', i, picture + '<span>' + esc(title) + '<small>' + esc(hint) + '</small></span>', 'you-option you-food');
      })
      .join('');
  } else {
    question = 'How do you look after things?';
    options = YOU_CARE.map((title, i) => packed('arc-you-pick', 'value', i, '<span>' + title + '</span><small>' + esc(TIERS[i].detail) + '</small>', 'you-option')).join('');
  }
  return (
    '<div class="arc you" data-game="you">' +
    dots +
    '<h3 class="you-question" tabindex="-1">' +
    question +
    '</h3><div class="you-options' +
    (step === 0 ? ' fields' : '') +
    '">' +
    options +
    '</div><p class="sheet-note">Find your match using the guide’s growth charts.</p>' +
    (step ? '<div class="match-bar">' + action('arc-you-back', 'Back', 'bookmark') + '</div>' : '') +
    gameFoot() +
    '</div>'
  );
}
function showYou() {
  Object.assign(you, { field: null, branch: null, tier: null });
  showSheet('Which Tama are you?', youBody());
}
function youPick(value) {
  const step = youStep();
  if (step === 0 && Object.hasOwn(ATLAS.fields, value)) you.field = value;
  else if (step === 1 && ATLAS.fields[you.field].branches[Number(value)]) you.branch = Number(value);
  else if (step === 2 && TIERS[Number(value)]) you.tier = Number(value);
  else return;
  const done = youStep() === 3;
  redrawGame(youBody(), done ? '.you-name' : '.you-question');
  if (done) {
    sfx('win');
    broadcast('You are ' + nm(ATLAS.fields[you.field].branches[you.branch].adults[you.tier]) + '!');
  } else sfx('good');
}

/* ---------- Hidden parade: tap the logo five times ---------- */
let brandTaps = [];
function parade() {
  if (document.querySelector('.parade') || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const ids = shuffled(collectibleIds('all')).slice(0, 9);
  const row = document.createElement('div');
  row.className = 'parade';
  row.setAttribute('aria-hidden', 'true');
  row.innerHTML = ids.map((id, i) => '<img src="' + esc(ATLAS.names[id].img) + '" alt="" style="--i:' + i + '">').join('');
  document.body.appendChild(row);
  row.addEventListener('animationend', (e) => e.target === row && row.remove());
  setTimeout(() => row.remove(), 12000);
  sfx('win');
  broadcast('A Tama parade marches by.');
}
document.querySelector('.brand')?.addEventListener('click', () => {
  const now = Date.now();
  brandTaps = brandTaps.filter((t) => now - t < 2500);
  brandTaps.push(now);
  if (brandTaps.length >= 5) {
    brandTaps = [];
    parade();
  }
});

function extrasClick(a) {
  const d = a.dataset;
  switch (d.action) {
    case 'arc-you-pick':
      youPick(d.value);
      return;
    case 'arc-you-back':
      if (you.branch !== null && you.tier === null) you.branch = null;
      else you.field = null;
      redrawGame(youBody(), '.you-question');
      return;
    case 'arc-you-again':
      Object.assign(you, { field: null, branch: null, tier: null });
      redrawGame(youBody(), '.you-question');
      return;
    case 'arc-you-share':
      shareText('I am ' + nm(ATLAS.fields[you.field].branches[you.branch].adults[you.tier]) + '! Which Tama are you?\nhttps://tamaatlas.com/#fun/you');
      return;
  }
}
