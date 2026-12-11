'use strict';
// Fun extras: Tama of the day, the "Who's that Tama?" silhouette quiz, and the sticker book with badges.
// Everything here reads the same data as the rest of the guide; nothing new is stored except the quiz best streak.

const QUIZ_BEST_KEY = 'paradise-quiz-best-v1';
const quiz = { scope: null, target: null, options: [], picked: null, streak: 0, best: 0, round: 0, hint: false, recent: [] };
try {
  quiz.best = Math.max(0, parseInt(localStorage.getItem(QUIZ_BEST_KEY) || '0', 10) || 0);
} catch {}

// Recolored twins share one silhouette, so they never appear together as quiz answers.
const twinBase = (id) => id.replace(/^(tropical|forest|icy)-/, '');
const shuffled = (list) => {
  const a = list.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
};
const funRoute = (id, scope = 'all') => collectibleRoute(id, scope) || collectibleRoute(id, 'all') || groups.get(id)[0];
const funTone = (r) => (r && r.field ? HABITATS[r.field].tone : '#f3eedf');

function routeLine(r) {
  if (r.kind === 'Adult') {
    const branch = ATLAS.fields[r.field].branches[r.branch];
    return HABITATS[r.field].short + ' · ' + nm(branch.id) + ' · ' + (disputed(branch, r.tier) ? 'Care tier disputed' : TIERS[r.tier].title);
  }
  if (r.kind === 'Secret') return modelsById[r.lockedModel].name + ' secret · Playdate during Young';
  if (r.kind === 'Gene') return 'My Lab exclusive · ' + HABITATS[r.field].short + ' · Special Food';
  if (r.kind === 'Alternate') return 'Alternate growth from Babymarutchi';
  return r.kind;
}

// Each column is a stage. A shell secret can start from several Young in the same field.
function growthStrip(id, r) {
  const field = ATLAS.fields[r.field];
  const stages = [['Baby', ATLAS.baby]];
  if (r.kind === 'Alternate') stages.push(['Adult', id]);
  else {
    if (!field || r.kind === 'Baby') return '';
    stages.push(['Kid', field.kid]);
    if (r.kind === 'Secret') {
      const eligible = chartBranches(r.field)
        .map((i) => field.branches[i].id)
        .filter((young) => secretsById[id].branches.includes(young));
      stages.push(['Young', ...eligible]);
    } else if (r.kind !== 'Kid') stages.push(['Young', field.branches[r.branch].id]);
    if (['Adult', 'Gene', 'Secret'].includes(r.kind)) stages.push(['Adult', id]);
  }
  const columns = stages.map(([label, ...ids]) => {
    const choices = ids.length > 1;
    const portraits = ids.map((s) =>
      '<span class="growth-form"><span class="growth-portrait">' + nimg(s) +
      '</span><small>' + softName(s) + '</small></span>'
    ).join('');
    return '<li><span class="growth-stage">' + (choices ? 'Young · any one' : label) +
      '</span><span class="growth-forms' + (choices ? ' growth-choices' : '') + '">' + portraits + '</span></li>';
  });
  return '<ol class="growth-strip growth-path' + (r.kind === 'Secret' ? ' growth-secret' : '') +
    '" aria-label="Growth path" role="list">' + columns.join('') + '</ol>';
}

/* ---------- Tama of the day ---------- */
function dailyPick(now = new Date()) {
  const ids = collectibleIds('all').filter((id) => funRoute(id).kind !== 'Alternate');
  const key = now.getFullYear() + '-' + (now.getMonth() + 1) + '-' + now.getDate();
  let h = 2166136261;
  for (const c of key) h = Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0;
  return ids[h % ids.length];
}
function dailyRow() {
  const id = dailyPick(),
    r = funRoute(id);
  return (
    '<div class="tama-daily">' +
    imgButton(
      id,
      r.field,
      r.branch,
      r.tier,
      '<span class="portrait" style="' + toneVars('tile', funTone(r)) + '">' +
        nimg(id) +
        '</span><span><small>Tama of the day' +
        (raised.has(id) ? ' · raised ✓' : '') +
        '</small><strong>' +
        esc(nm(id)) +
        '</strong><span class="tama-daily-line">' +
        esc(routeLine(r)) +
        '</span></span>',
      'tama-daily-main',
    ) +
    action('fun-quiz', '<span class="quiz-mini" aria-hidden="true">?</span>Who’s that Tama?', 'tama-daily-quiz') +
    '</div>'
  );
}

/* ---------- Who's that Tama? ---------- */
function quizPool(scope) {
  return collectibleIds(scope).filter((id) => funRoute(id, scope).kind !== 'Alternate');
}
function newRound() {
  const pool = quizPool(quiz.scope);
  let candidates = pool.filter((id) => !quiz.recent.includes(id));
  if (!candidates.length) candidates = pool;
  const target = candidates[Math.floor(Math.random() * candidates.length)];
  quiz.recent = [target, ...quiz.recent].slice(0, Math.max(1, Math.min(15, Math.floor(pool.length / 2))));
  const r = funRoute(target, quiz.scope);
  const fits = (id) => id !== target && twinBase(id) !== twinBase(target);
  const near = shuffled(pool.filter((id) => fits(id) && funRoute(id, quiz.scope).field === r.field));
  const picks = [];
  for (const id of [...near.slice(0, 2), ...shuffled(pool.filter(fits))]) {
    if (picks.length === 3) break;
    if (!picks.some((p) => twinBase(p) === twinBase(id))) picks.push(id);
  }
  quiz.target = target;
  quiz.options = shuffled([target, ...picks]);
  quiz.picked = null;
  quiz.hint = false;
  quiz.round++;
}
function quizBody() {
  const t = quiz.target,
    r = funRoute(t, quiz.scope),
    done = quiz.picked != null,
    right = quiz.picked === t;
  const scope =
    '<label class="control quiz-scope"><span>Characters from</span><select data-fun-scope>' +
    choice('all', 'All seven models', quiz.scope === 'all') +
    MODELS.map((m) => choice(m.id, m.name, m.id === quiz.scope)).join('') +
    '</select></label>';
  const options = quiz.options
    .map((id) => {
      const cls = done ? (id === t ? ' is-right' : id === quiz.picked ? ' is-wrong' : '') : '';
      return packed('fun-answer', 'id', id, esc(nm(id)), 'quiz-option' + cls, done ? 'disabled' : '');
    })
    .join('');
  let feedback = '';
  if (done) {
    feedback =
      '<p class="quiz-verdict">' +
      (right
        ? quiz.streak >= 3 && quiz.streak === quiz.best
          ? 'Correct! New best streak.'
          : 'Correct!'
        : 'Not quite. It’s ' + esc(nm(t)) + '.') +
      '</p>' +
      growthStrip(t, r) +
      '<p class="quiz-route">' +
      esc(routeLine(r)) +
      ' · ' +
      imgButton(t, r.field, r.branch, r.tier, 'How to raise it', 'text-link') +
      '</p>';
  } else if (quiz.hint) {
    feedback = '<p class="quiz-hint-text">Hint: ' + esc(r.field ? titleField(r.field) : routeLine(r)) + '.</p>';
  }
  return (
    '<div class="quiz">' +
    scope +
    '<div class="quiz-stage' +
    (done ? ' revealed' : '') +
    (quiz.hint || done ? ' tinted' : '') +
    '" style="' + toneVars('tile', funTone(r)) + '"><span class="quiz-rays" aria-hidden="true"></span><img class="quiz-art" src="' +
    esc(ATLAS.names[t].img) +
    '" alt="' +
    (done ? esc(nm(t)) : 'A mystery Tama, shown as a silhouette') +
    '" decoding="async"></div>' +
    '<p class="quiz-prompt">' +
    (done ? esc(nm(t)) : 'Who’s that Tama?') +
    '</p><div class="quiz-options" tabindex="-1" role="group" aria-label="Answers">' +
    options +
    '</div><div class="quiz-bar"><span class="quiz-score">Streak <b>' +
    quiz.streak +
    '</b></span><span class="quiz-score">Best <b>' +
    quiz.best +
    '</b></span>' +
    (done
      ? action('fun-next', 'Next Tama →', 'primary quiz-next')
      : action('fun-hint', quiz.hint ? 'Hint shown' : 'Hint', 'bookmark', quiz.hint ? 'disabled' : '')) +
    '</div><div class="quiz-feedback" role="status" aria-live="polite">' +
    feedback +
    '</div></div>'
  );
}
function showQuiz() {
  if (!quiz.scope) quiz.scope = typeof state !== 'undefined' && modelsById[state.model] ? state.model : 'all';
  newRound();
  showSheet('Who’s that Tama?', quizBody());
}
function redrawQuiz(focus) {
  const box = sheetBody.querySelector('.quiz');
  if (!box) return;
  box.outerHTML = quizBody();
  syncSheetCredit();
  if (focus) sheetBody.querySelector(focus)?.focus({ preventScroll: true });
}
function answerQuiz(id) {
  if (quiz.picked != null || !quiz.options.includes(id)) return;
  quiz.picked = id;
  if (id === quiz.target) {
    quiz.streak++;
    if (quiz.streak > quiz.best) {
      quiz.best = quiz.streak;
      try {
        localStorage.setItem(QUIZ_BEST_KEY, String(quiz.best));
      } catch {}
      if (quiz.best >= 3) celebrate();
    } else if (quiz.streak % 5 === 0) celebrate();
  } else quiz.streak = 0;
  sfx(id === quiz.target ? 'good' : 'bad');
  redrawQuiz('.quiz-next');
  broadcast(id === quiz.target ? 'Correct. ' + nm(quiz.target) : 'Not quite. It was ' + nm(quiz.target));
}

/* ---------- Sticker book and badges ---------- */
const FIELD_ORDER = ['land', 'water', 'sky', 'forest', 'tropical', 'ice', 'cosmic', 'newtama', 'tama'];
const GROUP_LABEL = { Secret: 'Shell secrets', Gene: 'My Lab exclusives', Alternate: 'Alternate growth' };
function stickerGroups(scope) {
  const sections = new Map();
  for (const id of allIds) {
    for (const r of groups.get(id)) {
      if (!COLLECT_KINDS.includes(r.kind) || !compatible(r, scope)) continue;
      const key = r.kind === 'Adult' ? r.field : r.kind;
      if (!sections.has(key)) sections.set(key, []);
      sections.get(key).push([id, r]);
    }
  }
  return sections;
}
function collectionStats() {
  const ids = collectibleIds('all');
  const s = { all: ids.length, total: 0, secrets: 0, genes: 0, fields: 0, bestField: 0, bestFieldTotal: 16 };
  for (const id of ids) {
    if (!raised.has(id)) continue;
    const r = collectibleRoute(id, 'all');
    s.total++;
    if (r.kind === 'Secret') s.secrets++;
    if (r.kind === 'Gene') s.genes++;
  }
  for (const [key, items] of stickerGroups('all')) {
    if (!HABITATS[key]) continue;
    const done = items.filter(([id]) => raised.has(id)).length, total = items.length;
    if (done) s.fields++;
    if (done / total > s.bestField / s.bestFieldTotal) {
      s.bestField = done;
      s.bestFieldTotal = total;
    }
  }
  return s;
}
const BADGES = [
  ['★', 'First adult', (s) => [s.total, 1]],
  ['♥', 'Tama family', (s) => [s.total, 10]],
  ['✿', 'Field master', (s) => [s.bestField, s.bestFieldTotal]],
  ['◎', 'Globetrotter', (s) => [s.fields, 6]],
  ['✦', 'Secret keeper', (s) => [s.secrets, 1]],
  ['⚗', 'Gene scientist', (s) => [s.genes, 1]],
  ['½', 'Halfway there', (s) => [s.total, Math.ceil(s.all / 2)]],
  ['♛', 'Completionist', (s) => [s.total, s.all]],
];
const BADGE_HELP = {
  'First adult': 'Raise any adult',
  'Tama family': 'Raise 10 adults',
  'Field master': 'Raise all 16 adults of one field',
  Globetrotter: 'Collect adults appearing in 6 habitats',
  'Secret keeper': 'Raise a shell secret',
  'Gene scientist': 'Raise a My Lab exclusive',
  'Halfway there': 'Raise half of all adults',
  Completionist: 'Raise every adult',
};
function earnedBadges(s = collectionStats()) {
  return BADGES.filter(([, , f]) => {
    const [v, goal] = f(s);
    return goal > 0 && v >= goal;
  }).map((b) => b[1]);
}
function badgeList(s) {
  return (
    '<ul class="badges">' +
    BADGES.map(([icon, title, f]) => {
      const [v, goal] = f(s),
        got = goal > 0 && v >= goal;
      return (
        '<li class="badge' +
        (got ? ' earned' : '') +
        '"><span class="badge-icon" aria-hidden="true">' +
        icon +
        '︎</span><span><b>' +
        esc(title) +
        '</b><small>' +
        (got ? 'Earned' : esc(BADGE_HELP[title]) + ' · ' + Math.min(v, goal) + '/' + goal) +
        '</small></span></li>'
      );
    }).join('') +
    '</ul>'
  );
}
function stickerBody(scope, badgesOpen = false) {
  const byGroup = stickerGroups(scope);
  const fields = modelsById[scope]?.fields || FIELD_ORDER;
  const order = [...fields, 'Secret', 'Gene', 'Alternate'].filter((k) => byGroup.has(k));
  const groupsHtml = order
    .map((key) => {
      const items = byGroup.get(key),
        done = items.filter(([id]) => raised.has(id)).length;
      // Adults in growth-chart order: branch, then care tier.
      if (FIELD_ORDER.includes(key)) items.sort((a, b) => a[1].branch - b[1].branch || a[1].tier - b[1].tier);
      return (
        '<section class="sticker-group"><h3>' +
        (HABITATS[key] ? habitatPreview(key) : ic({ Secret: 'key', Gene: 'sparkle', Alternate: 'egg' }[key])) +
        esc(FIELD_ORDER.includes(key) ? titleField(key) : GROUP_LABEL[key]) +
        ' <small>' +
        done +
        ' / ' +
        items.length +
        (done === items.length ? ' · complete!' : '') +
        '</small></h3><div class="sticker-track" aria-hidden="true"><i style="width:' +
        Math.round((done / items.length) * 100) +
        '%"></i></div><div class="sticker-grid">' +
        items
          .map(([id, r]) => {
            const got = raised.has(id);
            return packed(
              'fun-sticker', 'id', id,
              '<span class="sticker-art" style="' + toneVars('tile', funTone(r)) + '">' +
                nimg(id) +
                (got ? '<b class="sticker-check" aria-hidden="true">✓</b>' : '') +
                '</span><span class="sticker-name">' +
                esc(nm(id)) +
                '</span><span class="sr-only">' +
                (got ? 'Raised' : 'Not raised yet') +
                '</span>',
              'sticker' + (got ? ' got' : ''),
              'data-index="' + groups.get(id).indexOf(r) + '"',
            );
          })
          .join('') +
        '</div></section>'
      );
    })
    .join('');
  const { done, total } = collectionProgress(scope);
  const stats = collectionStats();
  return (
    '<div class="stickers" data-scope="' +
    esc(scope) +
    '"><p class="sheet-p">Tap a portrait for its raising route. Mark it as raised to fill its sticker in every habitat where it appears.</p>' +
    '<div class="sticker-summary"><label class="control quiz-scope"><span>Shell</span><select data-fun-sticker-scope>' +
    choice('all', 'All seven models', scope === 'all') +
    MODELS.map((m) => choice(m.id, m.name, m.id === scope)).join('') +
    '</select></label><p class="sticker-total"><b>' +
    done +
    '</b> of ' +
    total +
    ' unique stickers</p></div><details class="fold sticker-badges"' + (badgesOpen ? ' open' : '') + '><summary>' +
    ic('trophy') + ' Collection badges <small>' + earnedBadges(stats).length + ' / ' + BADGES.length + '</small></summary>' +
    badgeList(stats) + '</details>' +
    groupsHtml +
    '</div>'
  );
}
function showStickers(scope, badgesOpen = false) {
  const s = scope || (state.view === 'characters' ? state.indexModel : 'all') || 'all';
  showSheet('Sticker book', stickerBody(modelsById[s] || s === 'all' ? s : 'all', badgesOpen));
}

// Called after a character is marked as raised: celebrate any badge that just became earned.
function announceBadges(before) {
  const fresh = earnedBadges().filter((b) => !before.includes(b));
  if (!fresh.length) return;
  broadcast('Badge earned: ' + fresh.join(', '));
  const toast = document.createElement('div');
  toast.className = 'badge-toast';
  toast.setAttribute('aria-hidden', 'true');
  toast.innerHTML = '<span class="badge-icon">★︎</span><span><small>Badge earned</small><b>' + esc(fresh.join(' · ')) + '</b></span>';
  (sheet.open ? sheet : document.body).appendChild(toast);
  setTimeout(() => toast.remove(), 3200);
}

/* ---------- Events ---------- */
function funClick(a) {
  const d = a.dataset;
  switch (d.action) {
    case 'fun-quiz':
      showQuiz();
      return;
    case 'fun-answer':
      answerQuiz(d.id);
      return;
    case 'fun-next':
      newRound();
      redrawQuiz('.quiz-options');
      return;
    case 'fun-hint':
      quiz.hint = true;
      redrawQuiz('.quiz-options');
      return;
    case 'fun-stickers':
      showStickers();
      return;
    case 'fun-sticker': {
      const album = a.closest('.stickers'), scope = album.dataset.scope;
      const badgesOpen = album.querySelector('.sticker-badges').open, scroll = sheet.scrollTop;
      sheetHistory.push({
        modelScope: scope,
        restore() {
          showStickers(scope, badgesOpen);
          const sticker = sheetBody.querySelector('.sticker[data-id="' + d.id + '"][data-index="' + d.index + '"]');
          restoreSheetFocus(sticker, scroll);
        },
      });
      routeDetail(d.id, Number(d.index));
      return;
    }
  }
}
document.addEventListener('change', (e) => {
  const t = e.target;
  if (t.matches && t.matches('[data-fun-scope]')) {
    quiz.scope = t.value;
    quiz.recent = [];
    quiz.streak = 0;
    newRound();
    redrawQuiz('[data-fun-scope]');
  } else if (t.matches && t.matches('[data-fun-sticker-scope]')) {
    const box = sheetBody.querySelector('.stickers');
    if (box) box.outerHTML = stickerBody(t.value, box.querySelector('.sticker-badges').open);
    sheetBody.querySelector('[data-fun-sticker-scope]')?.focus({ preventScroll: true });
  }
});
