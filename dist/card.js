'use strict';
/* My Tama card: its own page (#card), the strip of its six numbers on the homepage, and the picture to share.
   Every number comes from elsewhere in the guide, and each one says what raises it and leads straight there:
   adults marked as raised and the collection badges (the sticker book), generations and the planet level
   (My Tama), and the best Mystery Tama and Who’s that Tama? streaks (Fun zone). Nothing new is stored.
   Uses helpers from app.js, tracker.js, fun.js, arcade.js and journey.js at call time. */

/* ---------- The six numbers ---------- */
// The level is the one for the shell of the latest adult recorded in My Tama, or else the shell My Tama is on.
const cardLevelModel = () => tamaLog[0]?.model || planetModel();
// A puzzle streak is still alive while today’s or yesterday’s puzzle was solved.
function liveStreak() {
  const s = arcade.stats,
    y = new Date();
  y.setDate(y.getDate() - 1);
  return s.last === dayKey() || s.last === dayKey(y) ? s.streak : 0;
}
// The badge closest to being earned, as [title, how to earn it, have, need], or null once all are earned.
function nextBadge(s = collectionStats()) {
  let best = null;
  for (const [, title, f] of BADGES) {
    const [v, goal] = f(s);
    if (!(goal > 0) || v >= goal) continue;
    if (!best || v / goal > best[2] / best[3]) best = [title, BADGE_HELP[title], Math.min(v, goal), goal];
  }
  return best;
}
// The numbers exactly as the picture shows them, in its order.
function cardNumbers() {
  const { done, total } = collectionProgress('all');
  const mid = cardLevelModel(),
    level = planetProgress(mid).level,
    gens = tamaLog.length;
  return [
    { key: 'raised', value: done + ' / ' + total, label: 'Adults raised' },
    { key: 'badges', value: earnedBadges().length + ' / ' + BADGES.length, label: 'Badges' },
    { key: 'generations', value: String(gens), label: gens === 1 ? 'Generation logged' : 'Generations logged' },
    { key: 'puzzle', value: String(arcade.stats.best), label: 'Best puzzle streak' },
    { key: 'quiz', value: String(quiz.best), label: 'Best quiz streak' },
    { key: 'level', value: level ? String(level) : '–', label: mid === 'neon' ? 'Galaxy level' : 'Planet level' },
  ];
}
// A picture for each number, so the boxes can be told apart at a glance.
const CARD_ICONS = { raised: 'faces', badges: 'trophy', generations: 'egg', puzzle: 'flame', quiz: 'target', level: 'planet' };
const cardMeter = ([have, need]) =>
  '<span class="card-meter" aria-hidden="true"><i style="width:' + (need ? Math.round((Math.min(have, need) / need) * 100) : 0) + '%"></i></span>';
// For each number: what raises it, where it stands, and the way there. `hint` is the short line on the homepage.
function cardGuide() {
  const { done, total } = collectionProgress('all');
  const next = nextBadge(),
    today = todayPuzzle(),
    streak = liveStreak();
  const mid = cardLevelModel(),
    planet = planetProgress(mid),
    galaxy = mid === 'neon',
    levelName = galaxy ? 'Galaxy level' : 'Planet level';
  const stage = run ? run.stage : '',
    result = run && Object.hasOwn(ATLAS.names, run.result) ? run.result : '';
  const latest = tamaLog[0];
  const step = (n, enabled) =>
    packed('card-level', 'step', n, n < 0 ? '−' : '+', 'card-step', 'data-model="' + mid + '" aria-label="' + levelName + (n < 0 ? ' down' : ' up') + '"' + (enabled ? '' : ' disabled'));
  return {
    raised: {
      hint: done >= total ? 'All raised' : 'Mark raised',
      how: 'Adults you have raised, on all seven shells. Tick each one off in the sticker book: tap its portrait, then <b>Mark as raised</b>.',
      now: done >= total ? 'Every adult is in your sticker book.' : total - done + ' still to raise.',
      meter: [done, total],
      act:
        action('card-go', 'Open the sticker book', 'primary', 'data-go="raised"') +
        (done < total ? action('card-go', ic('dice') + ' Surprise me', 'bookmark', 'data-go="surprise" title="Open an adult you have not raised yet"') : ''),
    },
    badges: {
      hint: next ? 'Next: ' + next[0] : 'All earned',
      how: 'Eight collection badges, all earned by raising adults.',
      now: next
        ? 'Closest: <b>' + esc(next[0]) + '</b>, ' + esc(next[1].charAt(0).toLowerCase() + next[1].slice(1)) + ' (' + next[2] + ' of ' + next[3] + ').'
        : 'All eight badges earned.',
      meter: next ? [next[2], next[3]] : null,
      act: action('card-go', 'See the badges', 'primary', 'data-go="badges"'),
    },
    generations: {
      hint: !run ? (latest ? 'Track next' : 'Track one') : stage === 'young' ? 'Record adult' : stage === 'adult' ? 'Start next' : 'Keep going',
      how: 'Each adult you record in My Tama: track your Tama as it grows, then tell the tracker who it became.',
      now: !run
        ? latest
          ? 'Latest: <b>' + esc(nm(latest.id)) + '</b>. Track your next Tama to add another.'
          : 'Start by tracking the Tama you are raising.'
        : stage === 'adult'
          ? (result ? '<b>' + esc(nm(result)) + '</b> is recorded. ' : '') + 'Start the next generation in My Tama.'
          : stage === 'young'
            ? 'Your Young grows up next. Record its adult in My Tama.'
            : 'You are tracking a ' + STAGE_NAMES[stage] + ' on ' + esc(modelsById[run.model].name) + '. Record its adult when it grows up.',
      meter: null,
      act:
        '<a class="primary card-link" href="#tama">' +
        (!run ? 'Track my Tama' : stage === 'young' ? 'Record its adult' : stage === 'adult' ? 'Start the next one' : 'Open My Tama') +
        '</a>',
    },
    puzzle: {
      hint: today && today.done ? (today.won ? 'Solved today' : 'Back tomorrow') : 'Play today',
      how: 'Days in a row you solve the daily Mystery Tama. Your best run is on the card.',
      now:
        today && today.done
          ? today.won
            ? 'Solved today. Current streak: ' + streak + '.'
            : 'Missed today. A new puzzle arrives at midnight.'
          : streak
            ? 'Current streak: ' + streak + '. Solve today’s puzzle to keep it going.'
            : 'Solve today’s puzzle to start a streak.',
      meter: null,
      act: action('card-go', today && today.done ? 'See today’s puzzle' : 'Play today’s puzzle', 'primary', 'data-go="puzzle"'),
    },
    quiz: {
      hint: 'Play',
      how: 'Silhouettes you name in a row in Who’s that Tama? Your best run is on the card.',
      now: quiz.best >= 10 ? 'You have the Sharp eye trophy.' : 'Ten in a row earns the Sharp eye trophy.',
      meter: null,
      act: action('card-go', 'Play Who’s that Tama?', 'primary', 'data-go="quiz"'),
    },
    level: {
      hint: 'Update',
      how:
        'Your ' + (galaxy ? 'galaxy' : 'planet') + ' level on ' + esc(modelsById[mid].name) +
        (latest ? ', the shell of your latest recorded adult' : '') +
        '. Copy it from <b>' + (galaxy ? 'Galaxy Lv.' : 'Planet Lv.') + '</b> on your device.',
      now: planetNext(mid),
      meter: [planet.level, 10],
      act:
        '<span class="card-stepper">' + step(-1, planet.level > 0) + step(1, planet.level < 10) + '</span>' +
        action('card-levels', ic('chart') + ' All levels', 'bookmark', 'data-model="' + mid + '"'),
    },
  };
}

/* ---------- On the homepage: the numbers, each a way to raise it ---------- */
// Two of the six lead to another page; the rest open the game or book that raises them.
const CARD_PAGES = { generations: '#tama', level: '#card/level' };
function cardStrip() {
  const nums = cardNumbers(),
    guideFor = cardGuide();
  const fresh = !raised.size && !tamaLog.length && !arcade.stats.best && !quiz.best && !planetProgress(cardLevelModel()).level;
  const tiles = nums
    .map((n) => {
      const [have, of] = n.value.split(' / ');
      const inner =
        '<b>' + ic(CARD_ICONS[n.key]) + '<span>' + esc(have) + (of ? '<small>/' + esc(of) + '</small>' : '') + '</span></b><span class="card-stat-label">' + esc(n.label) +
        '</span><em>' + esc(guideFor[n.key].hint) + '<span aria-hidden="true"> ›</span></em>';
      return CARD_PAGES[n.key]
        ? '<a class="card-stat" data-stat="' + n.key + '" href="' + CARD_PAGES[n.key] + '">' + inner + '</a>'
        : '<button type="button" class="card-stat" data-action="card-go" data-go="' + n.key + '" data-stat="' + n.key + '">' + inner + '</button>';
    })
    .join('');
  return (
    '<section class="card-strip" aria-labelledby="card-strip-title"><div class="card-strip-head lit"><h2 id="card-strip-title"><i class="mini-card" aria-hidden="true"><b></b>' +
    nimg(cardStar().star) +
    '<u></u><u></u></i>My Tama card</h2><a class="card-strip-all" href="#card">See and share ' +
    ic('arrow') +
    '</a></div>' +
    (fresh ? '<p class="card-strip-lead">Six numbers go on your card. Tap one to start raising it.</p>' : '') +
    '<div class="card-stats">' +
    tiles +
    '</div></section>'
  );
}

/* ---------- The page ---------- */
let cardUrl = null,
  cardFile = null,
  cardAlt = '',
  cardDrawing = 0,
  cardTimer = 0;
const cardImg = () => '<img class="card-img" src="' + cardUrl + '" width="' + CARD_W + '" height="' + CARD_H + '" alt="' + esc(cardAlt) + '">';
const cardCanShare = () => !!(cardFile && navigator.canShare && navigator.canShare({ files: [cardFile] }));
function cardButtons() {
  const share = cardCanShare();
  return (
    (share ? action('card-share', 'Share picture', 'primary') : '') +
    '<a class="' + (share ? 'bookmark' : 'primary') + ' card-save" download="my-tama-card.png" href="' + cardUrl + '">' + ic('image') + ' Save picture</a>'
  );
}
function cardAbout(d = cardData()) {
  const who = '<b>' + esc(nm(d.star)) + '</b>';
  const lead = tamaLog[0]
    ? who + ' is your latest adult from My Tama.'
    : raised.size
      ? who + ' is the latest adult you marked as raised. Record an adult in My Tama to show its shell too.'
      : who + ' is the Tama of the day, until you raise your first adult.';
  const shelf = d.shelf.length ? ' Along the bottom: ' + (d.shelf.length === 1 ? 'one more' : d.shelf.length + ' more') + ' you raised.' : '';
  return '<p class="card-about">' + lead + shelf + '</p>';
}
function cardRows() {
  const g = cardGuide();
  return (
    '<ul class="card-guide">' +
    cardNumbers()
      .map((n) => {
        const s = g[n.key];
        return (
          '<li class="card-row" id="card-' + n.key + '" data-stat="' + n.key + '" tabindex="-1"><div class="card-num">' + ic(CARD_ICONS[n.key]) + '<b>' + esc(n.value) +
          '</b><span>' + esc(n.label) + '</span></div><div class="card-row-text"><p>' + s.how + '</p><p class="card-now">' + s.now + '</p>' +
          (s.meter ? cardMeter(s.meter) : '') +
          '<div class="card-row-acts">' + s.act + '</div></div></li>'
        );
      })
      .join('') +
    '</ul>'
  );
}
function cardPage() {
  return (
    '<div class="card-page">' +
    intro('Your progress', 'My Tama card', 'Six numbers from your play. Raise them, then share your card.', 'idcard') +
    '<div class="card-layout"><section class="card-show" aria-label="Your card"><div class="card-preview">' +
    (cardUrl ? cardImg() : '<p class="card-wait" role="status">Drawing your card…</p>') +
    '</div><div class="card-actions"' + (cardUrl ? '' : ' hidden') + '>' + (cardUrl ? cardButtons() : '') + '</div>' +
    cardAbout() +
    '<p class="card-note">Drawn on this device; nothing is uploaded.<span class="card-hold"' + (cardUrl && !cardCanShare() ? '' : ' hidden') +
    '> On a phone you can also press and hold the picture to save it.</span></p><p class="card-credit">Tamagotchi pictures © BANDAI</p></section>' +
    '<section class="card-raise" aria-labelledby="card-raise-title"><h2 id="card-raise-title">Raise your numbers</h2><p class="card-raise-lead">Each box is on your card. Its button takes you to what raises it.</p>' +
    cardRows() +
    '</section></div><div class="card-foot"><a class="text-link" href="#tama">My Tama</a><a class="text-link" href="#fun">Fun zone</a><a class="text-link" href="#characters">Characters</a></div></div>'
  );
}
// Draws the picture for the page. A picture already on show stays until the new one is ready, so a change
// redraws it without a blank moment; only the newest of several drawings is shown. Its name is its own: the
// pages share one global scope, and a paintCard here replaced Memory match's, so its cards never turned over.
function paintTamaCard() {
  clearTimeout(cardTimer);
  const token = ++cardDrawing;
  const draw = async () => {
    let made = null;
    try {
      made = await drawCard();
    } catch {}
    if (token !== cardDrawing || state.view !== 'card') return;
    const holder = guide.querySelector('.card-page .card-preview'),
      bar = guide.querySelector('.card-page .card-actions');
    if (!holder || !bar) return;
    if (!made || !made.blob) {
      if (cardUrl) return;
      holder.innerHTML = '<p class="card-wait" role="status">The card could not load its picture.</p>';
      bar.innerHTML = action('card-retry', 'Try again', 'primary');
      bar.hidden = false;
      return;
    }
    const old = cardUrl,
      d = made.data;
    cardUrl = URL.createObjectURL(made.blob);
    cardFile = typeof File === 'function' ? new File([made.blob], 'my-tama-card.png', { type: 'image/png' }) : null;
    cardAlt =
      'My Tama card. ' + d.caption + ': ' + nm(d.star) + (d.origin ? ', ' + d.origin : '') + '. ' + d.stats.map(([value, label]) => label + ' ' + value).join(', ') + '.';
    const keep = bar.contains(document.activeElement) ? (document.activeElement.matches('.card-save') ? '.card-save' : '[data-action]') : '';
    holder.innerHTML = cardImg();
    bar.innerHTML = cardButtons();
    bar.hidden = false;
    if (keep) bar.querySelector(keep)?.focus({ preventScroll: true });
    guide.querySelector('.card-page .card-hold')?.toggleAttribute('hidden', cardCanShare());
    if (old) URL.revokeObjectURL(old);
  };
  if (cardUrl) cardTimer = setTimeout(draw, 150);
  else draw();
}
// After a game, the sticker book or a level sheet closes, fresh numbers: the strip's tiles and the page's boxes are
// drawn again, and the control that opened the sheet gets focus back.
function refreshCardViews() {
  const key = returnFocus && returnFocus.closest && returnFocus.closest('.card-strip, .card-page') ? cardControlKey(returnFocus) : null;
  const strip = guide.querySelector('.card-strip');
  if (strip) strip.outerHTML = cardStrip();
  const page = state.view === 'card' && guide.querySelector('.card-page');
  if (page) {
    page.querySelector('.card-guide').outerHTML = cardRows();
    page.querySelector('.card-about').outerHTML = cardAbout();
    paintTamaCard();
  }
  if (key) returnFocus = guide.querySelector(key) || returnFocus;
}
const cardControlKey = (el) =>
  el.dataset.go ? '[data-action="' + el.dataset.action + '"][data-go="' + el.dataset.go + '"]' + (el.closest('.card-strip') ? '.card-stat' : ':not(.card-stat)')
    : el.dataset.action ? '.card-page [data-action="' + el.dataset.action + '"]'
      : null;
document.getElementById('sheet').addEventListener('close', () => {
  if (!sheet.open) refreshCardViews();
});
// #card/level and the like open the page at that box.
function cardJump() {
  const m = /^#card\/([a-z]+)$/.exec(location.hash);
  const row = m && document.getElementById('card-' + m[1]);
  if (!row) return false;
  history.replaceState(history.state, '', '#card');
  row.focus({ preventScroll: true });
  // A jump, not the page's smooth scrolling: in Safari's engine a smooth scroll here stopped short and left the
  // level box's buttons below the outer screen. The box glows instead, so the jump is easy to follow.
  const root = document.documentElement,
    smooth = root.style.scrollBehavior;
  root.style.scrollBehavior = 'auto';
  row.scrollIntoView({ block: 'center' });
  root.style.scrollBehavior = smooth;
  row.classList.add('jumped');
  setTimeout(() => row.classList.remove('jumped'), 2000);
  return true;
}
function cardSurprise() {
  const left = collectibleIds('all').filter((id) => !raised.has(id));
  if (!left.length) return;
  const id = left[Math.floor(Math.random() * left.length)],
    r = collectibleRoute(id, 'all');
  openDetail({ id, field: r.field || undefined, br: r.branch ?? undefined, tier: r.tier ?? undefined });
}
function cardClick(a) {
  const d = a.dataset;
  switch (d.action) {
    case 'card-go':
      if (d.go === 'raised') showStickers('all');
      else if (d.go === 'badges') showStickers('all', true);
      else if (d.go === 'puzzle') openGame('mystery');
      else if (d.go === 'quiz') openGame('quiz');
      else if (d.go === 'surprise') cardSurprise();
      return;
    // The level box changes the level of the card's own shell, which can differ from the one My Tama shows.
    case 'card-level': {
      const mid = d.model;
      if (!Object.hasOwn(modelsById, mid)) return;
      const planet = planetProgress(mid);
      planet.level = Math.min(10, Math.max(0, planet.level + Number(d.step)));
      savePlanet(mid, planet);
      if (state.view === 'card') {
        renderPage();
        (guide.querySelector('[data-action="card-level"][data-step="' + d.step + '"]:not(:disabled)') ||
          guide.querySelector('[data-action="card-level"]:not(:disabled)'))?.focus({ preventScroll: true });
      }
      broadcast(levelSaid(mid));
      if (d.step === '1') sfx('good');
      return;
    }
    case 'card-levels':
      if (Object.hasOwn(modelsById, d.model)) showSheet('Planet levels', levelsBody(d.model));
      return;
    case 'card-share':
      if (cardFile && navigator.share) navigator.share({ files: [cardFile], title: 'My Tama card', text: 'My Tamagotchi Paradise collection on Tama Atlas' }).catch(() => {});
      return;
    case 'card-retry':
      paintTamaCard();
      return;
  }
}

/* ---------- The picture ---------- */
const CARD_W = 1080,
  CARD_H = 1350;
// The big portrait: the latest adult recorded in My Tama, else the latest marked as raised, else the Tama of the day.
function cardStar() {
  const mine = [...raised].filter((id) => Object.hasOwn(ATLAS.names, id));
  const recorded = tamaLog[0];
  if (recorded) return { star: recorded.id, caption: 'My latest adult', recorded, mine };
  if (mine.length) return { star: mine[mine.length - 1], caption: 'From my collection', recorded, mine };
  return { star: dailyPick(), caption: 'Tama of the day', recorded, mine };
}
function cardData() {
  const { star, caption, recorded, mine } = cardStar();
  return {
    star,
    caption,
    recordModel: recorded ? modelsById[recorded.model] : null,
    origin: recorded ? modelsById[recorded.model].name + ' · ' + labelField(recorded.field) : '',
    tone: recorded ? HABITATS[recorded.field].tone : funTone(funRoute(star, state.model)),
    shelf: mine.filter((id) => id !== star).slice(-8),
    stats: cardNumbers().map((n) => [n.value, n.label]),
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
  const [shellImg, starImg, ...shelfImgs] = await Promise.all([
    d.recordModel ? cardImage('art/models/' + d.recordModel.image + '.webp') : null,
    ...[d.star, ...d.shelf].map((id) => cardImage(ATLAS.names[id].img)),
  ]);
  if (!starImg) throw new Error('Missing featured portrait');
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
  if (d.recordModel) {
    g.font = body(32, 700);
    const labelWidth = g.measureText(d.origin).width;
    const iconSpace = shellImg ? 68 : 0;
    const width = Math.ceil(labelWidth + iconSpace) + 52;
    const left = (CARD_W - width) / 2;
    box(left, 269, width, 66, 33);
    g.fillStyle = d.recordModel.tint;
    g.fill();
    if (shellImg) {
      const scale = Math.min(55 / shellImg.width, 55 / shellImg.height);
      const w = shellImg.width * scale,
        h = shellImg.height * scale;
      g.drawImage(shellImg, left + 52 - w / 2, 302 - h / 2, w, h);
    }
    g.fillStyle = '#1b3437';
    g.fillText(d.origin, (CARD_W + iconSpace) / 2, 313);
  }
  const cy = d.recordModel ? 514 : 480;
  g.beginPath();
  g.arc(540, cy, d.recordModel ? 164 : 196, 0, Math.PI * 2);
  g.fillStyle = d.tone;
  g.fill();
  g.lineWidth = 10;
  g.strokeStyle = '#ccd7cf';
  g.stroke();
  sprite(starImg, 540, cy, d.recordModel ? 254 : 288);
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
