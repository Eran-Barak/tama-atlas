/* Fun zone extras: Which Tama are you?, the My Tama card picture, and a hidden parade.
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

/* ---------- My Tama card: a picture of the collection and scores ---------- */
const CARD_W = 1080,
  CARD_H = 1350;
let cardUrl = null;
function cardData() {
  const { done, total } = collectionProgress('all');
  const mine = [...raised].filter((id) => Object.hasOwn(ATLAS.names, id));
  let star = dailyPick(),
    caption = 'Tama of the day';
  if (tamaLog[0]) {
    star = tamaLog[0].id;
    caption = 'My latest adult';
  } else if (mine.length) {
    star = mine[mine.length - 1];
    caption = 'From my collection';
  }
  return {
    star,
    caption,
    tone: funTone(funRoute(star, state.model)),
    shelf: mine.filter((id) => id !== star).slice(-8),
    stats: [
      [done + ' / ' + total, 'Adults raised'],
      [earnedBadges().length + ' / ' + BADGES.length, 'Badges'],
      [String(tamaLog.length), tamaLog.length === 1 ? 'Generation logged' : 'Generations logged'],
      [String(arcade.stats.best), 'Best puzzle streak'],
      [String(quiz.best), 'Best quiz streak'],
      [planet.level ? String(planet.level) : '–', 'Planet level'],
    ],
  };
}
const cardImage = (src) =>
  new Promise((resolve) => {
    const im = new Image();
    im.onload = () => resolve(im);
    im.onerror = () => resolve(null);
    im.src = src;
  });
async function drawCard() {
  const d = cardData();
  try {
    await Promise.all([document.fonts.load('800 76px Bricolage'), document.fonts.load('600 30px "DM Sans"')]);
  } catch {}
  const [starImg, ...shelfImgs] = await Promise.all([d.star, ...d.shelf].map((id) => cardImage(ATLAS.names[id].img)));
  const c = document.createElement('canvas');
  c.width = CARD_W;
  c.height = CARD_H;
  const g = c.getContext('2d');
  const title = (px, weight = 800) => weight + ' ' + px + 'px Bricolage, "DM Sans", sans-serif',
    body = (px, weight = 500) => weight + ' ' + px + 'px "DM Sans", system-ui, sans-serif';
  const box = (x, y, w, h, r) => {
    g.beginPath();
    g.moveTo(x + r, y);
    g.arcTo(x + w, y, x + w, y + h, r);
    g.arcTo(x + w, y + h, x, y + h, r);
    g.arcTo(x, y + h, x, y, r);
    g.arcTo(x, y, x + w, y, r);
    g.closePath();
  };
  // Sprites are pixel art: scale them without smoothing, inside a square.
  const sprite = (im, cx, cy, size) => {
    if (!im) return;
    const k = Math.min(size / im.width, size / im.height),
      w = im.width * k,
      h = im.height * k;
    g.imageSmoothingEnabled = false;
    g.drawImage(im, Math.round(cx - w / 2), Math.round(cy - h / 2), Math.round(w), Math.round(h));
  };
  // Paper and frame
  g.fillStyle = '#d8f0cc';
  g.fillRect(0, 0, CARD_W, CARD_H);
  box(28, 28, CARD_W - 56, CARD_H - 56, 54);
  g.fillStyle = '#fff';
  g.fill();
  // Header
  g.save();
  box(28, 28, CARD_W - 56, CARD_H - 56, 54);
  g.clip();
  const band = g.createLinearGradient(0, 28, CARD_W, 250);
  band.addColorStop(0, '#174c48');
  band.addColorStop(1, '#12695d');
  g.fillStyle = band;
  g.fillRect(28, 28, CARD_W - 56, 222);
  g.restore();
  g.textBaseline = 'alphabetic';
  g.fillStyle = '#d8f0cc';
  g.font = body(30, 700);
  g.fillText('T A M A   A T L A S', 84, 110);
  g.fillStyle = '#fff';
  g.font = title(76);
  g.fillText('My Tama card', 80, 196);
  g.textAlign = 'right';
  g.fillStyle = '#d8f0cc';
  g.font = body(30, 600);
  g.fillText(new Date().toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }), CARD_W - 84, 110);
  // Featured Tama
  g.textAlign = 'center';
  g.beginPath();
  g.arc(540, 480, 196, 0, Math.PI * 2);
  g.fillStyle = d.tone;
  g.fill();
  g.lineWidth = 10;
  g.strokeStyle = '#ccd7cf';
  g.stroke();
  sprite(starImg, 540, 480, 288);
  g.fillStyle = '#516563';
  g.font = body(28, 700);
  g.fillText(d.caption.toUpperCase().split('').join(' '), 540, 738);
  g.fillStyle = '#1b3437';
  let px = 72;
  g.font = title(px);
  while (g.measureText(nm(d.star)).width > 900 && px > 40) g.font = title((px -= 4));
  g.fillText(nm(d.star), 540, 812);
  // Six numbers
  d.stats.forEach(([value, label], i) => {
    const x = 80 + (i % 3) * 312,
      y = 856 + Math.floor(i / 3) * 142;
    box(x, y, 296, 126, 26);
    g.fillStyle = '#f1f6ee';
    g.fill();
    g.fillStyle = '#1b3437';
    g.font = title(50);
    g.fillText(value, x + 148, y + 62);
    g.fillStyle = '#516563';
    g.font = body(24, 600);
    g.fillText(label, x + 148, y + 100);
  });
  // A few more from the collection
  if (d.shelf.length) {
    const gap = 112,
      left = 540 - ((d.shelf.length - 1) * gap) / 2;
    d.shelf.forEach((id, i) => {
      g.beginPath();
      g.arc(left + i * gap, 1206, 48, 0, Math.PI * 2);
      g.fillStyle = funTone(funRoute(id, state.model));
      g.fill();
      sprite(shelfImgs[i], left + i * gap, 1206, 68);
    });
  } else {
    g.fillStyle = '#516563';
    g.font = body(30, 500);
    g.fillText(raised.size ? 'One adult down, a whole sticker book to go.' : 'My sticker book is waiting for its first adult.', 540, 1216);
  }
  // Footer
  g.textAlign = 'left';
  g.fillStyle = '#174c48';
  g.font = body(32, 800);
  g.fillText('tamaatlas.com', 80, 1296);
  g.textAlign = 'right';
  g.fillStyle = '#516563';
  g.font = body(24, 500);
  g.fillText('Unofficial fan guide · Tamagotchi © BANDAI', CARD_W - 80, 1296);
  const blob = await new Promise((resolve) => c.toBlob(resolve, 'image/png'));
  return { blob, data: d };
}
function cardBody() {
  return (
    '<div class="arc card-maker" data-game="card"><p class="sheet-p">Your collection and scores as one picture, ready to save or share. It is drawn on this device; nothing is uploaded.</p><div class="card-preview"><p class="card-wait" role="status">Drawing your card…</p></div><div class="match-bar card-actions" hidden></div>' +
    gameFoot() +
    '</div>'
  );
}
function dropCard() {
  if (cardUrl) URL.revokeObjectURL(cardUrl);
  cardUrl = null;
}
async function showCard() {
  showSheet('My Tama card', cardBody());
  let made = null;
  try {
    made = await drawCard();
  } catch {}
  const holder = sheetBody.querySelector('.card-maker .card-preview'),
    bar = sheetBody.querySelector('.card-maker .card-actions');
  if (!holder || !bar) return; // the sheet was closed or changed while drawing
  if (!made || !made.blob) {
    holder.innerHTML = '<p class="card-wait">This browser could not draw the picture. Your sticker book has the same numbers.</p>';
    return;
  }
  dropCard();
  cardUrl = URL.createObjectURL(made.blob);
  const d = made.data;
  holder.innerHTML =
    '<img class="card-img" src="' +
    cardUrl +
    '" width="' +
    CARD_W +
    '" height="' +
    CARD_H +
    '" alt="My Tama card. ' +
    esc(d.caption + ': ' + nm(d.star) + '. ' + d.stats.map(([value, label]) => label + ' ' + value).join(', ')) +
    '.">';
  const file = typeof File === 'function' ? new File([made.blob], 'my-tama-card.png', { type: 'image/png' }) : null;
  const canShare = !!(file && navigator.canShare && navigator.canShare({ files: [file] }));
  bar.innerHTML =
    (canShare ? action('arc-card-share', 'Share picture', 'primary') : '') +
    '<a class="' +
    (canShare ? 'bookmark' : 'primary') +
    ' card-save" download="my-tama-card.png" href="' +
    cardUrl +
    '">Save picture</a>';
  bar.hidden = false;
  bar._file = file;
  arcStatus('Your card is ready.' + (canShare ? '' : ' On a phone you can also press and hold the picture to save it.'));
}
document.getElementById('sheet').addEventListener('close', dropCard);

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
    case 'arc-card-share': {
      const file = a.closest('.card-actions')?._file;
      if (file && navigator.share) navigator.share({ files: [file], title: 'My Tama card', text: 'My Tamagotchi Paradise collection on Tama Atlas' }).catch(() => {});
      return;
    }
  }
}
