'use strict';
// My Tama raising tracker, collection progress, quick answers and small shortcuts.
// Runs alongside app.js and uses its helpers at call time.

const RUN_KEY = 'paradise-my-tama-v1',
  RAISED_KEY = 'paradise-raised-v1',
  CALL_MS = 15 * 60 * 1000;
const STAGES = ['baby', 'kid', 'young', 'adult'];
const STAGE_NAMES = { baby: 'Baby', kid: 'Kid', young: 'Young', adult: 'Adult' };
const STAGE_LENGTH = { baby: 'lasts about 1 hour awake', kid: 'lasts 24–28 hours', young: 'lasts about 24 hours' };
const COLLECT_KINDS = ['Adult', 'Secret', 'Gene', 'Alternate'];
const COUNTERS = { mistakes: 'Care mistakes', hunger: 'Full Hunger refills', happy: 'Full Happy refills' };
// The device stops counting at six care mistakes, six full Hunger refills and six full Happy refills.
const COUNTER_MAX = { mistakes: 6, hunger: 6, happy: 6 };
let run = null,
  raised = new Set(),
  goalOffer = null;
const draft = { model: '', field: '', target: '', stage: 'baby' };

function validRun(r) {
  return (
    Boolean(r) &&
    typeof r === 'object' &&
    MODELS.some((m) => m.id === r.model && m.fields.includes(r.field)) &&
    STAGES.includes(r.stage) &&
    Object.keys(COUNTERS).every((k) => Number.isInteger(r[k]) && r[k] >= 0)
  );
}
let lastRunSave = null;
function readRun(raw) {
  const stored = JSON.parse(raw || 'null');
  if (!validRun(stored)) return null;
  const branches = ATLAS.fields[stored.field].branches;
  stored.branch = Object.keys(branches).includes(String(stored.branch)) ? Number(stored.branch) : null;
  if (!Object.hasOwn(ATLAS.names, stored.result)) stored.result = '';
  for (const [k, max] of Object.entries(COUNTER_MAX)) stored[k] = Math.min(stored[k], max);
  return stored;
}
try {
  lastRunSave = localStorage.getItem(RUN_KEY);
  run = readRun(lastRunSave);
  const list = JSON.parse(localStorage.getItem(RAISED_KEY) || '[]');
  if (Array.isArray(list)) raised = new Set(list.filter((id) => Object.hasOwn(ATLAS.names, id)));
} catch {}
function saveRun() {
  try {
    const raw = run ? JSON.stringify(run) : null;
    if (raw) localStorage.setItem(RUN_KEY, raw);
    else localStorage.removeItem(RUN_KEY);
    lastRunSave = raw;
  } catch {}
}
function saveRaised() {
  try {
    localStorage.setItem(RAISED_KEY, JSON.stringify([...raised]));
  } catch {}
}

/* ---------- Collection ---------- */
function collectibleRoute(id, mid) {
  return groups.get(id).find((r) => COLLECT_KINDS.includes(r.kind) && compatible(r, mid));
}
function collectibleIds(mid) {
  return allIds.filter((id) => collectibleRoute(id, mid));
}
function collectionProgress(mid) {
  const ids = collectibleIds(mid);
  return { done: ids.filter((id) => raised.has(id)).length, total: ids.length };
}
function collectionBar(mid) {
  const { done, total } = collectionProgress(mid),
    where = mid === 'all' ? 'all seven models' : modelsById[mid].name;
  const left = total - done;
  return (
    '<div class="collection-bar"><div class="collection-text"><strong>Raised ' +
    done +
    ' of ' +
    total +
    '</strong><span>adults on ' +
    esc(where) +
    '</span></div>' +
    '<div class="collection-track" role="progressbar" aria-valuemin="0" aria-valuemax="' +
    total +
    '" aria-valuenow="' +
    done +
    '" aria-label="Adults raised on ' +
    esc(where) +
    '"><i style="width:' +
    (total ? Math.round((done / total) * 100) : 0) +
    '%"></i></div>' +
    '<div class="collection-actions">' +
    action('fun-stickers', 'Sticker book', 'bookmark') +
    action('fun-quiz', 'Who’s that Tama?', 'bookmark') +
    (left
      ? action('my-surprise', 'Surprise me', 'bookmark', 'title="Open a random adult you have not raised yet"')
      : '<span class="collection-done">Collection complete!</span>') +
    '<label class="control collection-filter"><span class="sr-only">Collection filter</span><select data-my-change="raisedFilter">' +
    choice('all', 'Show everyone', state.raisedFilter === 'all') +
    choice('todo', 'Not raised yet', state.raisedFilter === 'todo') +
    choice('done', 'Raised', state.raisedFilter === 'done') +
    '</select></label></div></div>'
  );
}
function raisedButton(id) {
  const on = raised.has(id);
  return action('my-raised', on ? '✓ Raised' : 'Mark as raised', 'bookmark', selected(on));
}
function toggleRaised(id, button) {
  const on = !raised.has(id);
  const badgesBefore = earnedBadges();
  if (on) raised.add(id);
  else raised.delete(id);
  saveRaised();
  if (button) {
    button.textContent = on ? '✓ Raised' : 'Mark as raised';
    button.setAttribute('aria-pressed', String(on));
  }
  if (on) celebrate();
  if (state.view === 'characters') {
    const fromAlbum = returnFocus?.matches('[data-action="fun-stickers"]');
    renderPage();
    if (fromAlbum) returnFocus = guide.querySelector('[data-action="fun-stickers"]');
  }
  broadcast(nm(id) + (on ? ' added to' : ' removed from') + ' your collection');
  if (on) announceBadges(badgesBefore);
}
function surprise() {
  const mid =
    state.view === 'characters' && state.indexModel !== 'all' ? state.indexModel : state.view === 'characters' ? 'all' : state.model;
  const left = collectibleIds(mid).filter((id) => !raised.has(id));
  if (!left.length) return;
  const id = left[Math.floor(Math.random() * left.length)],
    r = collectibleRoute(id, mid);
  openDetail({ id, field: r.field || undefined, br: r.branch ?? undefined, tier: r.tier ?? undefined });
}

/* ---------- Tracker state ---------- */
function runField() {
  return ATLAS.fields[run.field];
}
function runBranch() {
  return run.branch == null ? null : runField().branches[run.branch];
}
function currentTamaId() {
  if (run.stage === 'adult') return run.result;
  if (run.stage === 'young') return runBranch()?.id;
  return run.stage === 'baby' ? ATLAS.baby : runField().kid;
}
function runPortrait() {
  return currentTamaId() || runField().kid;
}
function goalRoute() {
  return run.target ? groups.get(run.target)?.find((r) => r.kind === 'Adult' && r.field === run.field) || null : null;
}
function since(ts) {
  const m = Math.max(0, Math.round((Date.now() - ts) / 60000));
  if (m < 1) return 'just now';
  if (m < 60) return m + ' min ago';
  const h = Math.floor(m / 60);
  if (h < 48) return h + ' h' + (m % 60 ? ' ' + (m % 60) + ' min' : '') + ' ago';
  return Math.floor(h / 24) + ' days ago';
}
function clock(ms) {
  const s = Math.max(0, Math.ceil(ms / 1000));
  return String(Math.floor(s / 60)).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0');
}
function startRun() {
  const m = modelsById[draft.model] || modelsById[state.model];
  const field = m.fields.includes(draft.field) ? draft.field : m.start;
  const goal = draft.target ? groups.get(draft.target)?.find((r) => r.kind === 'Adult' && r.field === field) : null;
  const stage = ['baby', 'kid', 'young'].includes(draft.stage) ? draft.stage : 'baby',
    now = Date.now();
  run = {
    model: m.id,
    field,
    stage,
    born: now,
    stageStart: now,
    branch: goal && stage !== 'young' ? goal.branch : null,
    target: goal ? draft.target : '',
    mistakes: 0,
    hunger: 0,
    happy: 0,
    callEnds: 0,
    callDone: false,
    result: '',
  };
  goalOffer = null;
  saveRun();
}
function setStage(stage) {
  run.stage = stage;
  run.stageStart = Date.now();
  run.callEnds = 0;
  run.callDone = false;
  if (stage !== 'adult') run.result = '';
  saveRun();
}

/* ---------- Tracker page ---------- */
function trackerStagePath(field, stage, branch, adult, adultLabel) {
  const current = STAGES.indexOf(stage);
  const forms = [ATLAS.baby, ATLAS.fields[field].kid, branch?.id, adult];
  const steps = STAGES.map((step, i) => {
    const id = forms[i];
    let status = i < current ? 'Past' : i === current ? 'Now' : 'Later';
    if (i > current && step === 'young' && id) status = 'Planned';
    if (i > current && step === 'adult' && id) status = adultLabel;
    const description = id ? nm(id) : i <= current ? 'Character unrecorded' : 'Character undetermined';
    return (
      '<li' + (i === current ? ' aria-current="step"' : '') + '>' +
      '<span class="tama-stage-art' + (id ? '' : ' unknown') + '" aria-hidden="true">' +
      (id ? nimg(id) : ic('help')) +
      '</span><strong>' + STAGE_NAMES[step] + '</strong><small>' + status +
      '</small><span class="sr-only">, ' + esc(description) + '</span></li>'
    );
  });
  return '<ol class="tama-stage-path" role="list" aria-label="Growth stages" style="' +
    toneVars('tile', HABITATS[field].tone) + '">' + steps.join('') + '</ol>';
}
function branchPicker(label) {
  const fid = run.field,
    f = runField();
  const buttons = chartBranches(fid)
    .map((i) => {
      const b = f.branches[i],
        family = familyAt(fid, i);
      return packed(
        'my-branch',
        'index',
        i,
        nimg(b.id) +
          '<span><strong>' +
          esc(nm(b.id)) +
          '</strong><small>' +
          esc(family ? family.cell + ' cell' : 'No leading cell') +
          '</small></span>',
        'tama-branch' + (run.branch === i ? ' active' : ''),
        selected(run.branch === i),
      );
    })
    .join('');
  return '<div class="tama-branches" role="group" aria-label="' + esc(label) + '">' + buttons + '</div>';
}
function counter(key) {
  const value = run[key],
    pips =
      key === 'mistakes'
        ? ''
        : '<span class="tama-pips" aria-hidden="true">' +
          Array.from({ length: COUNTER_MAX[key] }, (_, i) => '<i' + (i < value ? ' class="on"' : '') + '></i>').join('') +
          '</span>';
  return (
    '<div class="tama-counter"><span class="tama-counter-label">' +
    careImage(key) +
    '<span>' +
    COUNTERS[key] +
    (COUNTER_MAX[key] ? '<small class="tama-max">' + (value >= COUNTER_MAX[key] ? 'Maximum reached' : 'Up to ' + COUNTER_MAX[key]) + '</small>' : '') +
    pips +
    '</span></span>' +
    '<div class="tama-stepper">' +
    packed('my-dec', 'key', key, '−', '', 'aria-label="One fewer: ' + COUNTERS[key] + '"' + (value ? '' : ' disabled')) +
    '<output aria-label="' +
    COUNTERS[key] +
    '">' +
    value +
    '</output>' +
    packed('my-inc', 'key', key, '+', '', 'aria-label="Add one: ' + COUNTERS[key] + '"' + (value >= (COUNTER_MAX[key] ?? Infinity) ? ' disabled' : '')) +
    '</div></div>'
  );
}
function goalStatus() {
  const r = goalRoute();
  if (!r) return '';
  const f = runField(),
    b = f.branches[r.branch],
    family = familyAt(run.field, r.branch),
    name = nm(run.target);
  const m = run.mistakes,
    h = run.hunger,
    p = run.happy,
    tier = r.tier;
  let tone = 'ok',
    text = '';
  const cell = family ? 'the ' + family.cell + ' cell' : 'no leading food cell (' + defaultMeal(run.field) + ' or a tie)';
  // Bandai names the peach on Orange Tropics and White Glacier; fan sources (December 2026) also find it on Neon Planets.
  const peachModel = ['orange', 'white', 'neon'].includes(run.model);
  const otherTier = alternativeTier(b, tier);
  const limits = [0, 1, 5, Infinity];
  const limit = otherTier == null ? limits[tier] : Math.max(limits[tier], limits[otherTier]);
  if (run.stage === 'young' && run.branch != null && run.branch !== r.branch) {
    return lostGoal(r, run.branch, name + ' comes from ' + nm(b.id) + ', but this Tama became ' + nm(runBranch().id) + '.');
  }
  if (m > limit) {
    const over = m - limit;
    const rule =
      limit === 0 ? name + ' needs zero care mistakes' : name + ' allows ' + (limit === 1 ? 'one care mistake' : 'five care mistakes') + ' at most';
    const fix = peachModel
      ? ' ' +
        (over === 1 ? 'A Golden Peach removes one care mistake' : over + ' Golden Peaches, one per care mistake,') +
        ' would put ' +
        name +
        ' back in reach' +
        (run.model === 'neon' ? ', if fans are right that Neon’s Egg Hunt gives one.' : '.')
      : '';
    return lostGoal(r, run.branch != null ? run.branch : r.branch, rule + '.', fix);
  }
  if (run.stage === 'baby') text = 'Next: during Kid, lead with ' + cell + ' to get ' + nm(b.id) + '.';
  else if (run.stage === 'kid' && run.branch !== r.branch) {
    tone = 'warn';
    text = 'This goal needs ' + nm(b.id) + '. Lead with ' + cell + '.';
  } else if (otherTier != null) {
    tone = 'warn';
    text = 'The illustrated chart places ' + name + ' in the ' + TIERS[tier].title.toLowerCase() +
      ' tier. The alternate reading places ' + name + ' in the ' + TIERS[otherTier].title.toLowerCase() + ' tier.';
  } else if (tier === 0) {
    if (run.stage === 'kid') text = 'Keep care mistakes at zero. Refills start counting in Young.';
    else if (h >= 5 && p >= 5) text = 'On track. Keep care mistakes at zero until it evolves.';
    else {
      const needH = Math.max(0, 5 - h),
        needP = Math.max(0, 5 - p);
      tone = 'warn';
      text =
        'Still needed: ' +
        [needH ? needH + ' full Hunger' : '', needP ? needP + ' full Happy' : ''].filter(Boolean).join(' and ') +
        (needH + needP === 1 ? ' refill' : ' refills') +
        ', with zero care mistakes.';
    }
  } else if (tier === 1) {
    if (m === 1) text = 'On track. No more care mistakes.';
    else if (run.stage === 'young' && h >= 5 && p >= 5) {
      tone = 'warn';
      text = 'Zero mistakes with five refills of both gives ' + nm(b.adults[0]) + ' instead. Make exactly one care mistake.';
    } else text = 'On track. Make one care mistake, or keep either refill count under five.';
  } else if (tier === 2) {
    if (m < 2) {
      tone = 'warn';
      text = 'Needs ' + (2 - m) + ' more care mistake' + (2 - m === 1 ? '' : 's') + ' (two to five in total).';
    } else text = 'On track with ' + m + ' care mistakes. Stop at five.';
  } else {
    if (m < 6) {
      tone = 'warn';
      text = 'Needs ' + (6 - m) + ' more care mistake' + (6 - m === 1 ? '' : 's') + ' (six in total, the most the device counts).';
    } else text = 'On track with ' + m + ' care mistakes.';
  }
  // During Young the counts are known: if they currently give a different adult, show that one.
  let showId = run.target,
    showTier = tier,
    label = otherTier == null ? 'Goal · ' + TIERS[tier].title : 'Goal · Sources differ';
  if (run.stage === 'young' && run.branch === r.branch && otherTier == null) {
    const t = predictedTier(m, h, p);
    if (b.adults[t] !== run.target && !disputed(b, t)) {
      showId = b.adults[t];
      showTier = t;
      label = 'Not there yet · If it evolved now';
      text = 'Your goal is ' + name + '. ' + text;
      if (tone === 'ok') tone = 'warn';
    }
  }
  return (
    '<div class="tama-goal ' +
    tone +
    '">' +
    imgButton(showId, run.field, r.branch, showTier, '<span class="portrait">' + nimg(showId) + '</span>', 'tama-goal-art') +
    '<div><small>' +
    esc(label) +
    '</small><strong>' +
    esc(nm(showId)) +
    '</strong><p>' +
    esc(text) +
    '</p></div>' +
    action('my-clear-goal', 'Remove', 'text-link', 'aria-label="Remove goal"') +
    '</div>'
  );
}
function alternativeTier(branch, tier) {
  return disputed(branch, tier) ? branch.disputed.find((i) => i !== tier) : null;
}
function lostGoal(r, branchIndex, why, fix = '') {
  const branch = runField().branches[branchIndex],
    t = predictedTier(run.mistakes, run.hunger, run.happy),
    id = branch.adults[t],
    otherTier = alternativeTier(branch, t),
    count = run.mistakes ? run.mistakes + ' care mistake' + (run.mistakes === 1 ? '' : 's') : 'no care mistakes',
    when = run.stage === 'young' ? 'would become if it evolved now' : 'is heading for if care stays like this';
  return (
    '<div class="tama-goal lost">' +
    imgButton(id, run.field, branchIndex, t, '<span class="portrait">' + nimg(id) + '</span>', 'tama-goal-art') +
    '<div><small>' + (otherTier == null ? 'Goal out of reach · Now heading for' : 'Goal out of reach · Illustrated chart') + '</small><strong>' +
    esc(nm(id)) +
    '</strong><p>With ' +
    esc(count) +
    (otherTier == null ? ', this is the adult it ' + when : ', the alternate reading predicts ' + esc(nm(branch.adults[otherTier]))) +
    '. ' +
    esc(why) +
    esc(fix) +
    '</p></div>' +
    action('my-clear-goal', 'Remove goal', 'text-link', 'aria-label="Remove goal ' + esc(nm(run.target)) + '"') +
    '</div>'
  );
}
function predictionCard() {
  const b = runBranch();
  if (!b) return '';
  const t = predictedTier(run.mistakes, run.hunger, run.happy),
    otherTier = alternativeTier(b, t);
  function result(i, label) {
    const id = b.adults[i];
    return imgButton(id, run.field, run.branch, i,
      '<span class="portrait">' + nimg(id) + '</span><span><small>' + label + '</small><strong>' +
      esc(nm(id)) + '</strong><span class="tier">' + TIERS[t].title + '</span>' + careBadges(t) + '</span>',
      'predicted-result ' + TIERS[t].tone);
  }
  if (otherTier != null)
    return '<h3>Possible adults</h3>' + result(t, 'Illustrated chart') + result(otherTier, 'Alternate reading') +
      '<details class="fold"><summary>Compare care charts</summary>' + disputeNote(b) + '</details>';
  return (
    '<h3>Heading for</h3>' +
    result(t, 'If it evolved now')
  );
}
function timerPanel() {
  const baby = run.stage === 'baby';
  const title = baby ? 'Cell timer' : 'Care-call timer';
  let body;
  if (run.callDone) {
    body = baby
      ? '<p class="tama-timer-done">15 minutes are up. Check Tama Cell for a new cell.</p><div class="tama-row">' +
        action('my-call-clear', 'OK', 'primary') +
        '</div>'
      : '<p class="tama-timer-done">Time’s up. Did the call go unanswered?</p><div class="tama-row">' +
        action('my-call-missed', 'Yes, add a care mistake', 'primary') +
        action('my-call-clear', 'No, I answered', 'bookmark') +
        '</div>';
  } else if (run.callEnds) {
    body =
      '<div class="tama-clock" id="tama-clock" role="timer" aria-live="off">' +
      clock(run.callEnds - Date.now()) +
      '</div><div class="tama-row">' +
      action('my-call-clear', 'Cancel', 'bookmark') +
      '</div>';
  } else {
    body =
      '<p>' +
      (baby
        ? '1 cell per 15 awake minutes in one field.'
        : 'Start it when your Tama calls on empty. Answer before it ends, or it counts as a care mistake.') +
      '</p><div class="tama-row">' +
      action('my-call-start', 'Start 15-minute timer', 'bookmark') +
      '</div>';
  }
  return '<section class="tama-panel tama-timer"><h3>' + ic('clock') + ' ' + title + '</h3>' + body + alertRow() + '</section>';
}
function stagePanel() {
  const f = runField(),
    fid = run.field,
    b = runBranch();
  const cellName = fieldCellName(fid),
    kid = nm(f.kid);
  if (run.stage === 'baby') {
    return (
      '<section class="tama-panel"><h3>' + ic('growth') + ' Grow four ' +
      esc(cellName) +
      's</h3><p>Stay ' +
      (isPlanet(fid) ? 'on ' : 'in the ') +
      '<b>' +
      esc(titleField(fid)) +
      '</b>. 1 cell per 15 awake minutes. 4 cells offer the Kid.</p>' +
      '<div class="tama-row">' +
      action('my-advance', 'It became ' + esc(kid), 'primary') +
      '</div></section>' +
      timerPanel()
    );
  }
  if (run.stage === 'kid') {
    const target = goalRoute()?.branch === run.branch ? run.target : '';
    const meal =
      run.branch == null
        ? ''
        : quickMeal(fid, run.branch) + '<p class="tama-links">' + foodLink(fid, run.branch, 'All foods for this cell', target, run.model) + '</p>';
    return (
      '<section class="tama-panel"><h3>' + ic('food') + ' Which food cell are you feeding?</h3><p>The food type with the most completed cells when Kid ends picks the Young.</p>' +
      branchPicker('Planned Young') +
      meal +
      '</section>' +
      '<section class="tama-panel"><h3>' + ic('heart') + ' Care so far</h3><p>Care mistakes count from Kid onward.</p>' +
      counter('mistakes') +
      '</section>' +
      timerPanel() +
      '<div class="tama-row tama-next">' +
      action('my-advance', b ? 'It became ' + esc(nm(b.id)) : 'It evolved into a Young', 'primary') +
      '</div>'
    );
  }
  if (run.stage === 'young') {
    const picker = b
      ? '<details class="fold"><summary>Got a different Young?</summary>' + branchPicker('Your Young') + '</details>'
      : '<h3>Which Young is it?</h3>' + branchPicker('Your Young');
    return (
      '<section class="tama-panel"><h3>' + ic('heart') + ' Care counts</h3><p>Tap as things happen. Lost count? Check Tama Cell.</p>' +
      counter('mistakes') +
      counter('hunger') +
      counter('happy') +
      '</section>' +
      '<section class="tama-panel">' +
      predictionCard() +
      picker +
      '</section>' +
      timerPanel() +
      '<div class="tama-row tama-next">' +
      action('my-advance', 'It evolved into an adult', 'primary') +
      '</div>'
    );
  }
  const id = run.result,
    r = id ? collectibleRoute(id, run.model) : null;
  return (
    '<section class="tama-panel tama-finish">' +
    (id ? '<span class="portrait">' + nimg(id) + '</span>' : '') +
    '<h3>You raised ' +
    esc(id ? nm(id) : 'an adult') +
    '!</h3><p>' + (id ? 'It’s in your collection now. ' : 'No adult was recorded for this run. ') +
    'Adults stay until you breed or start a new egg from <b>Lab Mode › Help › New Tama</b>.</p>' +
    (id && typeof NEEDS !== 'undefined' && NEEDS[id] ? needsNote(id) : '') +
    '<div class="tama-row">' +
    action('my-new', 'Start the next generation', 'primary') +
    (r ? imgButton(id, r.field, r.branch, r.tier, 'Open its page', 'bookmark') : '') +
    '</div></section>'
  );
}
function startForm() {
  const m = modelsById[draft.model] || modelsById[state.model];
  const fid = m.fields.includes(draft.field) ? draft.field : m.start,
    f = ATLAS.fields[fid];
  draft.model = m.id;
  draft.field = fid;
  if (draft.target && !f.branches.some((b) => b.adults.includes(draft.target))) draft.target = '';
  const goals = chartBranches(fid)
    .map((i) => {
      const b = f.branches[i],
        family = familyAt(fid, i);
      return (
        '<optgroup label="' +
        esc(nm(b.id) + ' · ' + (family ? family.cell + ' cell' : 'no leading cell')) +
        '">' +
        b.adults.map((id, t) => choice(id, nm(id) + ' · ' + TIERS[t].short, draft.target === id)).join('') +
        '</optgroup>'
      );
    })
    .join('');
  return (
    '<section class="tama-panel"><h2>' + ic('egg') + ' Start tracking</h2><div class="tama-form">' +
    '<label class="control"><span>Your model</span><select data-my-change="model">' +
    attrModelOptions(m.id) +
    '</select></label>' +
    '<label class="control"><span>' +
    (m.id === 'neon' ? 'Planet' : 'Field') +
    '</span><select data-my-change="field">' +
    m.fields.map((x) => choice(x, labelField(x) + (x === m.start ? ' · starting' : ' · unlocks later'), x === fid)).join('') +
    '</select></label>' +
    '<label class="control"><span>Goal (optional)</span><select data-my-change="target">' +
    choice('', 'No goal, see who I get', !draft.target) +
    goals +
    '</select></label>' +
    '<label class="control"><span>Stage right now</span><select data-my-change="stage">' +
    ['baby', 'kid', 'young'].map((s) => choice(s, s === 'baby' ? 'Egg or Baby' : STAGE_NAMES[s], draft.stage === s)).join('') +
    '</select></label>' +
    '</div>' + trackerStagePath(fid, draft.stage,
      draft.stage === 'young' ? null : f.branches.find((b) => b.adults.includes(draft.target)), draft.target, 'Goal') +
    '<div class="tama-row">' +
    action('my-start', 'Start tracking', 'primary') +
    '</div></section>'
  );
}
function myTamaPage() {
  state.raisedFilter ??= 'all';
  const head = intro(
    'Raising tracker',
    'My Tama',
    'Tap along as you play. See which adult is coming.',
    'egg',
  );
  const foot =
    planetPanel() +
    diaryPanel() +
    dataPanel() +
    '<div class="tama-foot">' +
    action('my-answers', 'Quick answers', 'text-link') +
    '<a class="text-link" href="#characters/' +
    esc(run ? run.model : state.model) +
    '">My collection</a><a class="text-link" href="#card">My Tama card</a></div>';
  if (!run)
    return '<div class="tama-page">' + head + startForm() + '<p class="tama-privacy">' + (typeof account !== 'undefined' ? account.storageLine() : 'Saved on this device only.') + '</p>' + foot + '</div>';
  const m = modelsById[run.model],
    fid = run.field,
    id = currentTamaId(),
    stageStart = Number(run.stageStart),
    hasStageStart = Number.isFinite(stageStart) && stageStart > 0;
  const offer =
    goalOffer && goalOffer.target !== run.target
      ? '<div class="note tama-offer">Switch to a new run aiming for <b>' +
        esc(nm(goalOffer.target)) +
        '</b>? This replaces the current one.<div class="tama-row">' +
        action('my-offer-yes', 'Start new run', 'primary') +
        action('my-offer-no', 'Keep current', 'bookmark') +
        '</div></div>'
      : '';
  const branch = runBranch();
  const tier = predictedTier(run.mistakes, run.hunger, run.happy);
  const prediction = run.stage === 'young' && branch ? branch.adults[tier] : '';
  const predictionLabel = prediction && disputed(branch, tier) ? 'Chart estimate' : 'Predicted';
  const adult = run.stage === 'adult' ? run.result : prediction || (goalRoute() ? run.target : '');
  const head2 =
    '<section class="tama-card"><div class="tama-now"><span class="portrait' +
    (id ? ' pet-spot" role="button" tabindex="0" aria-label="Pet ' + esc(nm(id)) + '"' : '" aria-hidden="true"') +
    ' style="' + toneVars('tile', HABITATS[fid].tone) + '">' +
    (id ? nimg(id) : ic('help')) +
    '</span><div><div class="overline">' +
    esc(m.name) +
    ' · ' +
    esc(titleField(fid)) +
    '</div><h2>' +
    (id ? esc(nm(id)) : 'Your ' + STAGE_NAMES[run.stage]) +
    '</h2>' +
    '<p class="muted">' +
    STAGE_NAMES[run.stage] +
    (hasStageStart ? ' since <span data-stage-age>' + since(stageStart) + '</span>' : '') +
    (STAGE_LENGTH[run.stage] ? ' · ' + STAGE_LENGTH[run.stage] : '') +
    '</p></div></div>' +
    (hasStageStart ? stageProgress() : '') +
    trackerStagePath(fid, run.stage, branch, adult, prediction ? predictionLabel : 'Goal') +
    '</section>';
  const tools =
    '<div class="tama-foot">' +
    (run.stage === 'kid' || run.stage === 'young' ? action('my-back', 'Back one stage', 'text-link') : '') +
    (run.stage !== 'adult' && !run.target ? action('my-pick-goal', 'Set a goal', 'text-link') : '') +
    action('my-reset', 'Reset tracker', 'text-link') +
    '</div>';
  return (
    '<div class="tama-page">' + head + offer + head2 + (run.stage === 'adult' ? '' : goalStatus()) + stagePanel() + tools + foot + '</div>'
  );
}
function homeTamaCard() {
  const { done, total } = collectionProgress(state.model);
  const progress =
    '<a class="tama-progress" href="#characters/' +
    esc(state.model) +
    '"><span>Collection</span><span class="collection-track" aria-hidden="true"><i style="width:' +
    (total ? Math.round((done / total) * 100) : 0) +
    '%"></i></span><b>' +
    done +
    ' / ' +
    total +
    '</b></a>';
  if (!run)
    return (
      '<div class="tama-home-wrap"><a class="tama-home" href="#tama"><span class="tama-egg lit" aria-hidden="true"></span><span><small>My Tama</small><strong>Track the Tama you’re raising</strong></span><b>Start</b></a>' +
      progress +
      todayRow() +
      clockRow() +
      dailyRow() +
      '</div>'
    );
  const id = currentTamaId();
  const bits = id ? [nm(id), STAGE_NAMES[run.stage]] : ['Your ' + STAGE_NAMES[run.stage]];
  if (run.stage === 'kid' || run.stage === 'young') bits.push(run.mistakes + ' care mistake' + (run.mistakes === 1 ? '' : 's'));

  return (
    '<div class="tama-home-wrap"><a class="tama-home" href="#tama"><span class="portrait" style="' + toneVars('tile', HABITATS[run.field].tone) + '">' +
    (id ? nimg(id) : ic('help')) +
    '</span><span><small>My Tama · ' +
    esc(modelsById[run.model].name) +
    '</small><strong>' +
    esc(bits.join(' · ')) +
    '<span data-home-timer>' + homeTimerText() + '</span>' +
    '</strong></span><b>Open</b></a>' +
    progress +
    todayRow() +
    clockRow() +
    dailyRow() +
    '</div>'
  );
}
function showResultPicker() {
  const b = runBranch(),
    t = predictedTier(run.mistakes, run.hunger, run.happy);
  const options = b.adults
    .map((id, i) =>
      packed(
        'my-result',
        'id',
        id,
        nimg(id) + '<span>' + esc(nm(id)) + '<small class="tier">' + TIERS[i].short +
          (disputed(b, i) ? ' · illustrated chart' : i === t ? ' · predicted' : '') + '</small></span>',
        'special-button' + (i === t ? ' predicted' : ''),
      ),
    )
    .join('');
  const others = [];
  const secret = ATLAS.specials.find((s) => s.field === run.field && modelsById[run.model].name === s.model);
  if (secret?.branches.includes(b.id)) others.push(secret.id);
  ATLAS.genes.filter((g) => run.model === 'neon' && g.field === run.field && g.branch === b.id).forEach((g) => others.push(g.id));
  const extra = others.length
    ? '<h3>Special results</h3><div class="special-list">' +
      others.map((id) => packed('my-result', 'id', id, nimg(id) + '<span>' + esc(nm(id)) + '</span>', 'special-button')).join('') +
      '</div>'
    : '';
  showSheet(
    'Who did you get?',
    '<p class="sheet-p">Pick the adult that appeared. It goes into your collection.</p><div class="special-list">' +
      options +
      '</div>' +
      extra,
  );
}
function showGoalPicker() {
  const fid = run.field,
    f = runField();
  const list = chartBranches(fid)
    .filter((i) => run.stage !== 'young' || run.branch == null || run.branch === i)
    .map((i) => {
      const b = f.branches[i];
      return (
        '<h3>' +
        esc(nm(b.id)) +
        '</h3><div class="special-list">' +
        b.adults
          .map((id, t) =>
            packed(
              'my-goal',
              'id',
              id,
              nimg(id) + '<span>' + esc(nm(id)) + '<small class="tier">' + TIERS[t].short + (disputed(b, t) ? ' · illustrated chart' : '') + '</small></span>',
              'special-button',
            ),
          )
          .join('') +
        '</div>'
      );
    })
    .join('');
  showSheet('Choose a goal', '<p class="sheet-p">The tracker will tell you what this adult still needs.</p>' + list);
}
function refreshTama(focus) {
  saveRun();
  if (state.view === 'tama' || state.view === 'growth') renderPage();
  if (focus) {
    const el = guide.querySelector(focus);
    if (el) el.focus({ preventScroll: true });
  }
}
function trackGoal(id) {
  const r = groups.get(id).find((x) => x.kind === 'Adult');
  if (!r) return;
  const route = groups.get(id)[state.detailRoute]?.kind === 'Adult' ? groups.get(id)[state.detailRoute] : r;
  const mid = modelForFood(route.field);
  closeSheet();
  if (
    run &&
    run.stage !== 'adult' &&
    run.field === route.field &&
    (run.stage !== 'young' || run.branch == null || run.branch === route.branch)
  ) {
    run.target = id;
    if (run.stage !== 'young') run.branch = route.branch;
    goalOffer = null;
    saveRun();
  } else if (run && run.stage !== 'adult') {
    goalOffer = { model: mid, field: route.field, target: id };
  } else {
    Object.assign(draft, { model: mid, field: route.field, target: id, stage: 'baby' });
    startRun();
  }
  updateView('tama');
}
function trackerClick(a) {
  const d = a.dataset;
  if (d.action.startsWith('my-call-') && readSharedRun()) return;
  switch (d.action) {
    case 'my-start':
      startRun();
      refreshTama('[data-action="my-advance"]');
      broadcast('Tracking started');
      return;
    case 'my-branch':
      run.branch = Number(d.index);
      refreshTama('[data-action="my-branch"][data-index="' + d.index + '"]');
      return;
    case 'my-inc':
    case 'my-dec': {
      const key = d.key;
      if (!Object.hasOwn(COUNTERS, key)) return;
      run[key] = Math.min(COUNTER_MAX[key] ?? Infinity, Math.max(0, run[key] + (d.action === 'my-inc' ? 1 : -1)));
      refreshTama('[data-action="' + d.action + '"][data-key="' + key + '"]:not(:disabled)');
      const b = run.stage === 'young' ? runBranch() : null;
      const tier = predictedTier(run.mistakes, run.hunger, run.happy);
      const otherTier = b ? alternativeTier(b, tier) : null;
      let message = COUNTERS[key] + ': ' + run[key];
      if (b) message += otherTier == null ? '. Heading for ' + nm(b.adults[tier]) :
        '. Possible adults: ' + nm(b.adults[tier]) + ' or ' + nm(b.adults[otherTier]);
      broadcast(message);
      return;
    }
    case 'my-call-start':
      run.callEnds = Date.now() + CALL_MS;
      run.callDone = false;
      if (alertOn) unlockAudio();
      refreshTama('[data-action="my-call-clear"]');
      return;
    case 'my-call-clear':
      run.callEnds = 0;
      run.callDone = false;
      refreshTama('[data-action="my-call-start"]');
      restoreTitle();
      return;
    case 'my-call-missed':
      run.mistakes = Math.min(run.mistakes + 1, COUNTER_MAX.mistakes);
      run.callEnds = 0;
      run.callDone = false;
      refreshTama('[data-action="my-call-start"]');
      restoreTitle();
      broadcast('Care mistakes: ' + run.mistakes);
      return;
    case 'my-advance':
      if (run.stage === 'baby') {
        setStage('kid');
        refreshTama('[data-action="my-advance"]');
        window.scrollTo(0, 0);
      } else if (run.stage === 'kid') {
        if (run.branch == null) {
          broadcast('Choose the Young it became first');
          guide.querySelector('.tama-branch')?.focus();
          return;
        }
        setStage('young');
        refreshTama('[data-action="my-advance"]');
        window.scrollTo(0, 0);
      } else if (run.stage === 'young') {
        if (run.branch == null) {
          broadcast('Choose your Young first');
          guide.querySelector('.tama-branch')?.focus();
          return;
        }
        showResultPicker();
      }
      return;
    case 'my-result': {
      if (!Object.hasOwn(ATLAS.names, d.id)) return;
      closeSheet();
      const youngId = run.branch != null ? runBranch().id : null,
        badgesBefore = earnedBadges();
      setStage('adult');
      run.result = d.id;
      raised.add(d.id);
      saveRaised();
      logGeneration();
      refreshTama('[data-action="my-new"]');
      window.scrollTo(0, 0);
      evolutionReveal(
        d.id,
        youngId,
        earnedBadges().filter((b) => !badgesBefore.includes(b)),
      );
      broadcast('You raised ' + nm(d.id));
      return;
    }
    case 'my-new':
      Object.assign(draft, { model: run.model, field: run.field, target: '', stage: 'baby' });
      run = null;
      refreshTama('[data-action="my-start"]');
      window.scrollTo(0, 0);
      return;
    case 'my-back': {
      const i = STAGES.indexOf(run.stage);
      if (i > 0) setStage(STAGES[i - 1]);
      refreshTama('[data-action="my-advance"]');
      return;
    }
    case 'my-reset':
      // One tap used to wipe the tracked Tama at once; ask first, since nothing brings it back.
      showSheet(
        'Reset the tracker?',
        '<p class="sheet-p">The tracker forgets this Tama: its stage, care mistakes and Hunger and Happy counts. Your collection stays.</p><div class="tama-row">' +
          action('my-reset-yes', 'Reset tracker', 'primary') +
          action('my-reset-no', 'Keep tracking', 'bookmark') +
          '</div>',
      );
      return;
    case 'my-reset-no':
      closeSheet();
      return;
    case 'my-reset-yes':
      closeSheet();
      if (!run) return;
      Object.assign(draft, { model: run.model, field: run.field, target: run.target, stage: 'baby' });
      run = null;
      goalOffer = null;
      refreshTama('[data-action="my-start"]');
      broadcast('Tracker reset');
      return;
    case 'my-pick-goal':
      showGoalPicker();
      return;
    case 'my-goal': {
      const r = groups.get(d.id)?.find((x) => x.kind === 'Adult' && x.field === run.field);
      if (!r) return;
      closeSheet();
      run.target = d.id;
      if (run.stage !== 'young') run.branch = r.branch;
      refreshTama('.tama-goal-art');
      return;
    }
    case 'my-clear-goal':
      run.target = '';
      refreshTama('[data-action="my-pick-goal"]');
      return;
    case 'my-offer-yes':
      Object.assign(draft, { ...goalOffer, stage: 'baby' });
      startRun();
      refreshTama('[data-action="my-advance"]');
      return;
    case 'my-offer-no':
      goalOffer = null;
      refreshTama();
      return;
    case 'my-track':
      trackGoal(state.detail);
      return;
    case 'my-raised':
      toggleRaised(state.detail, a);
      return;
    case 'my-surprise':
      surprise();
      return;
    case 'my-answers':
      showAnswers();
      return;
    case 'my-alert':
      alertOn = !alertOn;
      try {
        localStorage.setItem(ALERT_KEY, alertOn ? '1' : '0');
      } catch {}
      if (alertOn) {
        unlockAudio();
        beep();
        if ('Notification' in window && Notification.permission === 'default') {
          try {
            Promise.resolve(Notification.requestPermission()).then(refreshTimerPanel).catch(() => {});
          } catch {}
        }
      }
      refreshTimerPanel();
      broadcast(alertOn ? 'Timer alerts on' : 'Timer alerts off');
      return;
    case 'my-sync-send':
      sendSync();
      return;
    case 'my-backup':
      downloadBackup();
      return;
    case 'my-restore-yes':
      applyRestore();
      return;
    case 'my-www-move':
      wwwMove();
      return;
    case 'my-www-backup':
      downloadBackup(wwwMessage);
      return;
    case 'my-www-go':
      goToMainSite();
      return;
    case 'my-restore-no':
      startBackupAction();
      backupMessage('');
      return;
    case 'my-answer':
      showAnswers(d.id);
      return;
  }
}
document.addEventListener('change', (e) => {
  const key = e.target.dataset.myChange;
  if (!key) return;
  if (key === 'raisedFilter') {
    state.raisedFilter = e.target.value;
    state.page = 0;
    rerender();
    guide.querySelector('[data-my-change="raisedFilter"]')?.focus({ preventScroll: true });
    return;
  }
  draft[key] = e.target.value;
  if (key === 'model') {
    draft.field = '';
    draft.target = '';
  }
  if (key === 'field') draft.target = '';
  renderPage();
  guide.querySelector('[data-my-change="' + key + '"]')?.focus({ preventScroll: true });
});
// Another tab may have answered the call, advanced the stage, or started a different run.
function readSharedRun() {
  const previous = run;
  try {
    const raw = localStorage.getItem(RUN_KEY);
    if (raw === lastRunSave) return false;
    run = readRun(raw);
    lastRunSave = raw;
  } catch {
    return false;
  }
  if (previous?.born !== run?.born || previous?.stage !== run?.stage || previous?.branch !== run?.branch) {
    goalOffer = null;
    if (sheet.open && sheet.querySelector('[data-action="my-result"], [data-action="my-goal"]')) closeSheet();
  }
  const onlyTimerChanged = previous && run && Object.keys({ ...previous, ...run }).every((key) =>
    key === 'callEnds' || key === 'callDone' || previous[key] === run[key]);
  if (onlyTimerChanged) refreshTimerPanel();
  else if (state.view === 'tama' || state.view === 'growth') renderPage();
  if (!run?.callEnds && !run?.callDone) restoreTitle();
  return true;
}
function homeTimerText() {
  if (run?.callDone) return ' · timer finished';
  return run?.callEnds ? ' · timer running' : '';
}
function refreshTimerPanel() {
  const home = guide.querySelector('[data-home-timer]');
  if (home) home.textContent = homeTimerText();
  const panel = guide.querySelector('.tama-timer');
  if (!panel || !run) return;
  const focus = panel.contains(document.activeElement) && document.activeElement.dataset.action;
  panel.outerHTML = timerPanel();
  if (focus) {
    const next = guide.querySelector('.tama-timer [data-action="' + focus + '"]') || guide.querySelector('.tama-timer button');
    next?.focus({ preventScroll: true });
  }
}
function finishCall() {
  readSharedRun();
  if (!run?.callEnds || run.callDone || run.callEnds > Date.now()) return;
  run.callDone = true;
  saveRun();
  refreshTimerPanel();
  document.title = 'Time’s up · My Tama · Tama Atlas';
  timerFinished();
  broadcast(run.stage === 'baby' ? 'Cell timer finished' : 'Care-call timer finished');
}
function updateTrackerTime() {
  if (!run) return;
  const age = guide.querySelector('[data-stage-age]');
  if (age) {
    const label = since(run.stageStart);
    if (age.textContent !== label) {
      age.textContent = label;
      const progress = guide.querySelector('.stage-time');
      if (progress) progress.outerHTML = stageProgress();
    }
  }
  if (run.callDone) {
    document.title = 'Time’s up · My Tama · Tama Atlas';
    return;
  }
  if (!run.callEnds) return;
  const left = run.callEnds - Date.now();
  if (left > 0) {
    const el = document.getElementById('tama-clock');
    if (el) el.textContent = clock(left);
    document.title = clock(left) + ' · My Tama timer · Tama Atlas';
    return;
  }
  // Only one tab should announce the completed call. Recheck the saved run after taking the lock.
  if (navigator.locks) {
    navigator.locks.request(RUN_KEY, { ifAvailable: true }, (lock) => {
      if (lock) finishCall();
    }).catch(finishCall);
  } else finishCall();
}
window.addEventListener('storage', (event) => {
  if (event.storageArea !== localStorage) return;
  if (event.key === RUN_KEY || event.key === null) {
    if (readSharedRun()) updateTrackerTime();
  }
  if (event.key === ALERT_KEY || event.key === null) {
    alertOn = localStorage.getItem(ALERT_KEY) === '1';
    refreshTimerPanel();
  }
});
function resumeTrackerTime() {
  readSharedRun();
  updateTrackerTime();
}
window.addEventListener('pageshow', resumeTrackerTime);
document.addEventListener('visibilitychange', () => {
  if (!document.hidden) resumeTrackerTime();
});
setInterval(updateTrackerTime, 1000);

/* ---------- Celebration ---------- */
function celebrate() {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const box = document.createElement('div');
  box.className = 'confetti';
  box.setAttribute('aria-hidden', 'true');
  const colors = ['#f6a5b5', '#79c3a9', '#e4c55a', '#a4c3ec', '#af96c6', '#ffb37a'];
  for (let i = 0; i < 36; i++) {
    const piece = document.createElement('i');
    piece.style.cssText =
      'left:' +
      Math.random() * 100 +
      '%;background:' +
      colors[i % colors.length] +
      ';animation-delay:' +
      (Math.random() * 0.35).toFixed(2) +
      's;animation-duration:' +
      (1.1 + Math.random() * 0.9).toFixed(2) +
      's;transform:rotate(' +
      Math.round(Math.random() * 360) +
      'deg)';
    box.appendChild(piece);
  }
  (sheet.open ? sheet : document.body).appendChild(box);
  setTimeout(() => box.remove(), 2400);
}

/* ---------- Quick answers ---------- */
const FAQ_URL = 'https://tamagotchi-official.com/us/series/paradise/faq/';
const ANSWERS = [
  [
    'Fun zone and progress',
    'trophy',
    [
      [
        'games',
        'Where are the games and puzzles?',
        'In the <a href="#fun" data-dismiss-sheet>Fun zone</a>: a daily Mystery Tama puzzle, four action games in the Zoom Arcade, Who’s that Tama?, memory match, trivia, Flags and UFO practice, a mystery egg, Which Tama are you?, and your sticker book.',
        ['games', 'puzzle', 'quiz', 'fun', 'memory', 'trivia', 'arcade', 'action', 'practice'],
      ],
      [
        'card',
        'How do I raise the numbers on my Tama card?',
        'Your <a href="#card" data-dismiss-sheet>My Tama card</a> shows six numbers, and its page says what raises each one: adults you mark as raised in the sticker book, the badges they earn, adults you record in My Tama, your best Mystery Tama and Who’s that Tama? streaks, and the planet level from your device. The home page has a button for each.',
        ['card', 'my tama card', 'player card', 'share', 'picture', 'streak', 'badges', 'stats', 'progress'],
      ],
      [
        'planet-level',
        'How do I level up my planet?',
        'Raise a Kid, a Young and an adult for the first three levels. Later goals depend on your shell. <button type="button" class="text-link" data-action="jr-levels">See the goals for your shell</button>.',
        ['planet level', 'level up', 'unlock', 'second field', 'third field', 'lv'],
      ],
      [
        'missions',
        'What are missions?',
        'Goals such as feeding 500 foods or visiting seven planets. The first three shells have 22, and each pays a trophy and 1,000 Gotchi Points. <button type="button" class="text-link" data-action="jr-missions">Open the checklist</button>.',
        ['missions', 'trophy', 'trophies', 'achievements', 'goals'],
      ],
    ],
  ],
  [
    'Setup and settings',
    'list',
    [
      [
        'lab-mode',
        'How do I open Lab Mode?',
        'Press and hold the zoom dial. Minigames, the shop, settings and Help live there.',
        ['lab', 'menu', 'dial', 'settings'],
      ],
      [
        'time',
        'How do I change the time or the volume?',
        'Open <b>Lab Mode › Settings</b>, then choose <b>Time</b> or <b>Sound</b>.',
        ['clock', 'date', 'sound', 'mute', 'volume'],
      ],
      [
        'clock',
        'How do I see the clock?',
        'Wake the screen from standby, or leave the Tama Space view open for a while.',
        ['time', 'watch'],
      ],
      [
        'language',
        'Can I change the language later?',
        'Only by resetting the device. It supports English, French, Spanish, German, Portuguese, Italian, Japanese, Simplified Chinese and Korean.',
        ['languages', 'reset', 'english', 'japanese'],
      ],
      [
        'planet-names',
        'Are Cosmic Star and Cosmic Planet the same?',
        'Yes. Bandai names the three Neon Planets planets two ways. Its manual and FAQ say Cosmic Planet, New Tamagotchi Planet and Tamagotchi Planet, as this guide does. Its English product page says Cosmic Star, New Tamagotchi Star and Tamagotchi Star. <a href="#growth/neon/cosmic/0/guided" data-dismiss-sheet>Open the Cosmic Planet chart</a>.',
        ['cosmic star', 'new tamagotchi star', 'tamagotchi star', 'planet names', 'neon names'],
      ],
      [
        'deco',
        'Can I put Deco items on my Tama?',
        'No. Deco items decorate your planet, not the Tama you are raising.',
        ['deco', 'decorate', 'decoration', 'items'],
      ],
      [
        'battery',
        'How long do batteries last?',
        'A fresh pair of AAA batteries gives about 10 hours of play. The device is not waterproof, and lost data cannot be recovered.',
        ['batteries', 'aaa', 'waterproof', 'data', 'save'],
      ],
    ],
  ],
  [
    'Care and growth',
    'growth',
    [
      [
        'perfect',
        'Why didn’t I get the perfect-care adult?',
        'Zero care mistakes is only half of it. During Young you also need five full Hunger refills and five full Happy refills. <a href="#tama" data-dismiss-sheet>Count them in My Tama</a>.',
        ['perfect', 'refills', 'hunger', 'happy', 'wrong adult'],
        true,
      ],
      [
        'max-mistakes',
        'How many care mistakes can my Tama have?',
        'The device counts up to six. Six or more always gives the 6-mistake adult of that Young. Full Hunger and Happy refills are counted up to six each; perfect care needs zero mistakes and five of each.',
        ['six', 'maximum', 'cap', 'limit', 'how many mistakes', 'spiral'],
      ],
      [
        'mistake',
        'What counts as a care mistake?',
        'A call from an empty Hunger or Happy meter that goes unanswered for about 15 minutes. TamaVault also counts a sickness left untreated (fan-reported). Mistakes add up from Kid through Young and cannot be undone, except with a Golden Peach on Orange Tropics and White Glacier; fan sources find it on Neon Planets too.',
        ['care mistake', 'call', '15 minutes', 'golden peach'],
        true,
      ],
      [
        'default-young',
        'Why did I get the fourth Young?',
        'No single food cell was ahead when Kid ended. Pellets add no food points, and a tie between cell types also gives the default Young.',
        ['pellets', 'tie', 'sprout', 'float', 'rocky', 'mech', 'default'],
        true,
      ],
      [
        'new-egg',
        'My Tama died. How do I get a new egg?',
        'Hold <b>C</b> and press <b>A</b>, then choose <b>New Egg</b>.',
        ['death', 'dead', 'died', 'egg', 'tama star', 'restart'],
      ],
      [
        'breed',
        'How do I breed or start the next generation?',
        'After raising an adult, open <b>Lab Mode › Help › New Tama</b>. One device is enough to breed.',
        ['breeding', 'new tama', 'generation', 'marry'],
      ],
      [
        'released',
        'Can I still care for Tamas I released?',
        'No. A Tama Field holds four released Tamas, or eight after the expansion on Orange Tropics, White Glacier and Neon Planets. When it is full, the earliest one leaves.',
        ['release', 'field', 'expansion', 'eight', 'four'],
      ],
      [
        'sleep',
        'When does my Tama sleep?',
        'You can wake it from 6:00 AM and it wakes on its own at 10:00 AM. You can put it to bed from 7:00 PM and it sleeps on its own at 10:00 PM. <a href="#play/' +
          '{model}' +
          '/timing" data-dismiss-sheet>See daily timing</a>.',
        ['sleep', 'wake', 'bedtime', 'night', 'morning'],
        true,
      ],
    ],
  ],
  [
    'Connecting',
    'swap',
    [
      [
        'connect',
        'Which devices can connect?',
        'Every Tamagotchi Paradise shell connects with every other one and with in-store Lab Tamas. Paradise does not connect to Tamagotchi Uni, Original or Connection, and Uni download codes do not work.',
        ['connection', 'uni', 'link', 'compatible', 'dock'],
      ],
      [
        'link-games',
        'Why can’t I find the two-player minigames?',
        'Link minigames need Orange Tropics, White Glacier or Neon Planets on both sides. They are not on Pink Land, Blue Water, Purple Sky or Jade Forest.',
        ['hockey', 'shooting', 'link play', 'two player', 'multiplayer'],
      ],
      [
        'items',
        'Can I send any item to any shell?',
        'Almost. Bandai’s Japanese FAQ says an item added with a newer shell cannot be sent to a shell released before it. Characters added with Jade Forest also cannot be scanned on Pink Land, Blue Water or Purple Sky.',
        ['gift', 'trade', 'items', 'jade'],
      ],
      [
        'secret',
        'How do I get my shell’s secret adult?',
        'During the Young stage, use <b>Playdate</b> with two different Paradise versions. Gifts do not count, and the default fourth Young cannot become the secret adult.',
        [
          'secret',
          'exclusive',
          'playdate',
          'chodracotchi',
          'mermarintchi',
          'yayacorntchi',
          'tatsutchi',
          'manapatchi',
          'hobohorntchi',
          'mimimimitchi',
        ],
        true,
      ],
    ],
  ],
  [
    'Codes and shop',
    'bag',
    [
      [
        'sale',
        'When are the shop sales?',
        'Food and Snacks are 50% off on the 5th, 15th and 25th. Toys (play equipment) and Deco items are 50% off on the 10th, 20th and 30th. Sales follow the date set on your Tamagotchi.',
        ['sale', 'discount', 'half price', 'cheap', '50%', 'bargain'],
      ],
      [
        'stars',
        'Does anything special happen on certain days?',
        'Shooting stars may appear at night on days that are multiples of seven. Birthdays, New Year and Christmas can bring special events too.',
        ['shooting star', 'event', 'birthday', 'christmas', 'new year', 'calendar'],
      ],
      [
        'code-where',
        'Where do I type a code?',
        'Hold the Zoom dial to open the Lab menu. A SHOP CODE goes under <b>Shop › Shop Code</b>. A LAB CODE goes under <b>Lab Log › Microscope › Lab Code</b>. The <a href="#codes" data-dismiss-sheet>Codes page</a> shows the steps.',
        ['code', 'codes', 'enter', 'type', 'where', 'shop code', 'lab code', 'menu'],
      ],
      [
        'shop-code',
        'Can I reuse a SHOP CODE?',
        'Yes. Once unlocked, the item stays in the shop, and the same code works on any Paradise shell.',
        ['code', 'codes', 'shop', 'password'],
      ],
      [
        'shop-code-fail',
        'I entered a SHOP CODE and nothing arrived',
        'Check the code for typos, make sure you have enough Gotchi Points, and free up item storage if it is full.',
        ['code', 'codes', 'not working', 'gotchi points', 'storage'],
      ],
      [
        'lab-code',
        'Can I reuse a LAB CODE?',
        'Yes. See what it unlocked under <b>Lab Log › Microscope › Collection</b>. The <a href="#codes/lab" data-dismiss-sheet>Codes page</a> lists Lab codes to try.',
        ['code', 'codes', 'lab log', 'microscope', 'sticker'],
      ],
    ],
  ],
  [
    'My Lab Tamagotchi',
    'scope',
    [
      [
        'mylab-connect',
        'What does My Lab connect to?',
        'Any Paradise shell, but not in-store Lab Tamas or another My Lab. Special Food and the Lab need a Neon Planets shell.',
        ['my lab', 'special food', 'connect'],
      ],
      [
        'mylab-search',
        'How do I find Tamas on My Lab?',
        'Collect food in the Egg Hunt, then take it on a Tama Search. The field and the food you bring decide who you meet. See the <button type="button" class="text-link" data-action="lab-search" data-field="land">Tama Search table</button>.',
        ['tama search', 'egg hunt', 'find', 'rare'],
      ],
      [
        'mylab-special-food',
        'When can my Neon Planets get Special Food?',
        'Only while your current Tama is an adult. Accepting it starts a new egg. Raise the baby on the planet shown under Special Food › Raising and feed the Special Food once as a Kid and once as a Young. The result is likely, not guaranteed.',
        ['special food', 'gene', 'docking', 'neon', 'exclusive'],
      ],
      [
        'mylab-garden',
        'How many Tamas fit in the Lab garden?',
        'Six. Only adults can be released there, a seventh swaps with one already inside, and released Tamas cannot come back.',
        ['garden', 'release', 'six'],
      ],
      [
        'mylab-breed',
        'Can my Paradise Tama breed with Tamas from My Lab?',
        'Yes. Bandai confirms that Tamas found in My Lab can breed with Tamas released there.',
        ['breed', 'my lab', 'garden', 'playdate'],
      ],
      [
        'mylab-items',
        'Can I send items or points back to My Lab?',
        'No. Items only travel from My Lab to Paradise, and Gotchi Points do not transfer.',
        ['items', 'gotchi points', 'transfer'],
      ],
      [
        'mylab-case',
        'My case blocks the connection',
        'Take off the star-shaped dial part of the Paradise case before docking.',
        ['case', 'dial', 'dock', 'star'],
      ],
    ],
  ],
];
function answerText(html) {
  return html.replace('{model}', state.model);
}
function showAnswers(openId) {
  const body = ANSWERS.map(
    ([group, , items]) =>
      '<h3>' +
      group +
      '</h3>' +
      items
        .map(
          ([id, q, a, , community]) =>
            '<details class="fold answer" id="answer-' +
            id +
            '"' +
            (id === openId ? ' open' : '') +
            '><summary>' +
            esc(q) +
            '</summary><p>' +
            answerText(a) +
            (community ? ' <span class="answer-tag">Community-tested</span>' : '') +
            '</p></details>',
        )
        .join(''),
  ).join('');
  showSheet(
    'Quick answers',
    '<p class="sheet-p">Short answers to the questions players ask most. The planet level, mission and six-mistake answers come from community guides. Other unmarked answers come from Bandai.</p>' +
      body +
      '<div class="source-links">' +
      sourceLink(FAQ_URL, 'Bandai · Paradise FAQ') +
      sourceLink(SALE_URL, 'Bandai · Lab research note 12 (Japanese)') +
      '</div>',
  );
  if (openId) {
    const el = document.getElementById('answer-' + openId);
    if (el) {
      el.scrollIntoView({ block: 'center' });
      el.querySelector('summary').focus({ preventScroll: true });
    }
  }
}
function answerMatches(query) {
  const out = [];
  for (const [group, icon, items] of ANSWERS)
    for (const [id, q, a, keys] of items) {
      const rank = Math.min(
        matchRank(query, [q, id, ...keys]),
        query.length > 3 && searchKey(a.replace(/<[^>]+>/g, ' ')).includes(query) ? 2 : 3,
      );
      if (rank < 3)
        out.push({
          rank,
          title: q,
          detail: 'Quick answer · ' + group,
          image: '<span class="answer-mark" aria-hidden="true">' + ic(icon) + '</span>',
          attr: 'data-action="my-answer" data-id="' + id + '"',
        });
    }
  return out;
}

/* ---------- Shortcuts ---------- */
document.addEventListener('keydown', (e) => {
  if (e.key !== '/' || e.ctrlKey || e.metaKey || e.altKey || sheet.open) return;
  const t = e.target;
  if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable)) return;
  e.preventDefault();
  const field = guide.querySelector('#hero-query,[data-input="guide-query"],[data-input="query"],[data-input="code-query"]');
  if (field) {
    field.focus();
    field.select?.();
    return;
  }
  location.hash = '#search';
  requestAnimationFrame(() => guide.querySelector('[data-input="guide-query"]')?.focus());
});

/* ---------- Today: shop sales and sky events (Bandai Lab research note 12) ---------- */
const SALE_URL = 'https://tamagotchi-official.com/jp/news/01_1347/';
const SALES = { food: 'Food and Snacks', toys: 'Toys and Deco items' };
function saleKind(day) {
  return [5, 15, 25].includes(day) ? 'food' : [10, 20, 30].includes(day) ? 'toys' : '';
}
function todayNote(now = new Date()) {
  const kind = saleKind(now.getDate());
  let text;
  if (kind) text = '<b>Sale today:</b> ' + SALES[kind] + ' 50% off.';
  else {
    const next = new Date(now);
    let days = 0;
    do {
      next.setDate(next.getDate() + 1);
      days++;
    } while (!saleKind(next.getDate()) && days < 12);
    text = 'Next sale ' + (days === 1 ? 'tomorrow' : 'in ' + days + ' days') + ': ' + SALES[saleKind(next.getDate())] + '.';
  }
  if (now.getDate() % 7 === 0) text += ' Shooting stars tonight, maybe.';
  return text + specialDayNote(now);
}
function todayRow() {
  return (
    '<button type="button" class="tama-today" data-action="my-answer" data-id="sale"><span>' +
    ic('tag') +
    '<span class="sr-only">Today</span></span><span>' +
    todayNote() +
    '</span></button>'
  );
}

/* ---------- Timer alerts ---------- */
const ALERT_KEY = 'paradise-timer-alert';
let alertOn = false,
  audioContext = null;
try {
  alertOn = localStorage.getItem(ALERT_KEY) === '1';
} catch {}
function restoreTitle() {
  document.title = 'Tama Atlas · Tamagotchi Paradise ' + slugView[state.view];
}
function unlockAudio() {
  try {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return;
    audioContext = audioContext || new Ctx();
    if (audioContext.state === 'suspended') audioContext.resume();
  } catch {}
}
function beep() {
  try {
    unlockAudio();
    if (!audioContext) return;
    const start = audioContext.currentTime;
    [0, 0.26, 0.52].forEach((offset, i) => {
      const tone = audioContext.createOscillator(),
        gain = audioContext.createGain();
      tone.type = 'square';
      tone.frequency.value = i === 2 ? 1175 : 880;
      gain.gain.setValueAtTime(0.0001, start + offset);
      gain.gain.exponentialRampToValueAtTime(0.1, start + offset + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + offset + 0.2);
      tone.connect(gain);
      gain.connect(audioContext.destination);
      tone.start(start + offset);
      tone.stop(start + offset + 0.22);
    });
  } catch {}
}
function timerFinished() {
  if (!alertOn) return;
  try {
    navigator.vibrate?.([180, 90, 180]);
  } catch {}
  beep();
  if (!('Notification' in window) || Notification.permission !== 'granted') return;
  const baby = run.stage === 'baby';
  const title = baby ? 'Cell timer finished' : 'Care-call timer finished';
  const options = {
    body: baby ? 'Check Tama Cell for a new cell.' : '15 minutes are up. Did the call go unanswered?',
    tag: 'tama-timer',
    icon: 'art/icons/icon-192.png',
  };
  const direct = () => {
    try {
      new Notification(title, options);
    } catch {}
  };
  if (navigator.serviceWorker && navigator.serviceWorker.controller)
    navigator.serviceWorker.ready.then((reg) => reg.showNotification(title, options)).catch(direct);
  else direct();
}
function alertRow() {
  const permission = window.Notification?.permission;
  let note = permission ? 'Sound and optional notifications when the timer ends.' : 'Play a sound when the timer ends.';
  if (alertOn) {
    if (permission === 'granted') note = 'Sound and notifications are on. Keep the guide open in a tab.';
    else if (permission === 'denied') note = 'Sound is on. Notifications are blocked in your browser settings.';
    else note = 'Sound is on. Keep the guide open in a tab.';
  }
  return (
    '<div class="tama-alert">' +
    action('my-alert', alertOn ? 'Alerts on' : 'Alerts off', 'bookmark', selected(alertOn)) +
    '<small>' +
    note +
    '</small></div>'
  );
}

/* ---------- Backup and restore ---------- */
const BACKUP_KEYS = [
  RUN_KEY,
  RAISED_KEY,
  SERVING_PLANS_KEY,
  ALERT_KEY,
  'paradise-field-guide-favorites-v1',
  'paradise-preferred-model',
  'paradise-travel-v1',
  'paradise-theme',
  'paradise-start-dismissed',
  'paradise-quiz-best-v1',
  'paradise-arcade-v1',
  'paradise-history-v1',
  'paradise-planet-v1',
  'paradise-planets-v2',
  'paradise-codes-v1',
  'paradise-sim-v1', // the shell simulators' saved games (sim-core.js)
];
// File backups can contain every local simulator save. One-time codes use the smaller Worker limits.
const BACKUP_FILE_BYTES = 64_000_000;
const SYNC_SECTION_LIMIT = 100000, SYNC_BODY_LIMIT = 300000;
let pendingRestore = null, backupAction = 0, backupFeedback = '', restoreCode = '';
function startBackupAction() {
  pendingRestore = null;
  restoreCode = '';
  return ++backupAction;
}
function dataPanel() {
  return (
    '<div class="acct-line"><p data-acct-line>' +
    (typeof account !== 'undefined' ? account.line() : 'Keep your progress on every device with a free account.') +
    '</p>' +
    action('acct-open', 'Account', 'bookmark') +
    '</div>' +
    '<details class="fold tama-data"' + (backupFeedback ? ' open' : '') + '><summary>Back up or move my data</summary><p>Your tracker, collection and saved characters live in this browser, and in your account if you are signed in to one. Download a backup to keep a copy of your own, or to carry them to another phone or computer.</p>' +
    '<div class="tama-row">' +
    action('my-backup', 'Download backup', 'bookmark') +
    '<label class="bookmark tama-file">Restore from a file<input type="file" accept=".json,application/json" data-my-file class="sr-only"></label></div>' +
    '<h4 class="sync-head">Move to another device with a code</h4><p>On this device, tap <b>Get a code</b>. On the other device, open My Tama and enter the code within 24 hours. The code works once.</p>' +
    '<div class="tama-row">' +
    action('my-sync-send', 'Get a code', 'bookmark') +
    '</div><form class="tama-row sync-form" data-sync-form><label class="sr-only" for="sync-code">Code from your other device</label><input id="sync-code" class="sync-input" inputmode="text" autocomplete="one-time-code" autocapitalize="characters" spellcheck="false" maxlength="12" placeholder="Enter code"><button type="submit" class="bookmark">Receive</button></form>' +
    '<p class="note">A code stores a copy of the data above on the Tama Atlas server until it is used, or for 24 hours at most. Nothing else is collected.</p>' +
    '<div id="backup-message" role="status">' + backupFeedback + '</div></details>'
  );
}
function backupMessage(html, actionId = backupAction) {
  if (actionId !== backupAction) return;
  backupFeedback = html;
  const box = document.getElementById('backup-message');
  if (box) box.innerHTML = html;
}
async function downloadBackup(report = backupMessage) {
  const actionId = startBackupAction();
  const backup = await currentBackup(report);
  if (actionId !== backupAction) return;
  if (!backup) return;
  if (!Object.keys(backup.data).length) return report('<p class="note">There is no saved progress to back up yet.</p>');
  const day = backup.exported.slice(0, 10);
  const file = new Blob([JSON.stringify(backup, null, 1)], { type: 'application/json' });
  if (file.size > BACKUP_FILE_BYTES) return report('<p class="note">This backup exceeds the 64 MB file limit.</p>');
  const url = URL.createObjectURL(file);
  const link = document.createElement('a');
  link.href = url;
  link.download = 'tama-atlas-backup-' + day + '.json';
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
  report('<p class="note">Backup downloaded as tama-atlas-backup-' + day + '.json.</p>');
}
function readBackup(file) {
  if (!file) return;
  const actionId = startBackupAction();
  if (file.size > BACKUP_FILE_BYTES) {
    backupMessage('<p class="note">This file exceeds the 64 MB backup limit. Your saved data is unchanged.</p>');
    return;
  }
  backupMessage('<p class="note">Reading your backup…</p>');
  file
    .text()
    .then((text) => {
      if (actionId === backupAction) previewBackup(JSON.parse(text));
    })
    .catch(() => {
      backupMessage('<p class="note">This file could not be read as a Tama Atlas backup. Your saved data is unchanged.</p>', actionId);
    });
}
function previewBackup(parsed, source = 'Backup from ') {
  if (!parsed || parsed.app !== 'tama-atlas' || !parsed.data || typeof parsed.data !== 'object' || Array.isArray(parsed.data)) throw new Error('format');
  const entries = Object.entries(parsed.data).filter(([key]) => BACKUP_KEYS.includes(key));
  if (!entries.length || entries.some(([, value]) => typeof value !== 'string')) throw new Error('format');
  let count = null;
  try {
    const list = JSON.parse(parsed.data[RAISED_KEY]);
    if (Array.isArray(list)) count = list.length;
  } catch {}
  const when =
    typeof parsed.exported === 'string' && !Number.isNaN(Date.parse(parsed.exported))
      ? new Date(parsed.exported).toLocaleDateString(undefined, { year: 'numeric', month: 'long', day: 'numeric' })
      : 'an unknown date';
  pendingRestore = entries;
  const raised = count == null ? '' : ' with ' + count + ' raised adult' + (count === 1 ? '' : 's');
  restorePrompt(source + when + raised + '. Restoring replaces the saved sections included in this backup.');
}
function restorePrompt(message, retry = false) {
  backupMessage('<div class="note">' + esc(message) + '<div class="tama-row">' +
    action('my-restore-yes', retry ? 'Try restore again' : 'Restore now', 'primary') +
    action('my-restore-no', 'Cancel', 'bookmark') + '</div></div>');
  if (retry) document.querySelector('[data-action="my-restore-yes"]')?.focus({ preventScroll: true });
}
async function currentBackup(report = backupMessage) {
  // Closing a simulator can leave its last save waiting for another tab's turn to write.
  if (typeof TSIM !== 'undefined' && TSIM.pendingSave) await TSIM.pendingSave;
  const data = {};
  try {
    for (const key of BACKUP_KEYS) {
      const value = localStorage.getItem(key);
      if (value != null) data[key] = value;
    }
  } catch {
    report('<p class="note">This browser could not read all of your saved data. Try again.</p>');
    return null;
  }
  return { app: 'tama-atlas', version: 1, exported: new Date().toISOString(), data };
}
function syncRequest(path, body) {
  return fetch(path, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }).then((r) =>
    r
      .json()
      .catch(() => ({}))
      .then((data) => {
        if (!r.ok) {
          const err = new Error(data?.error || 'The server did not answer properly. Try again in a minute.');
          err.status = r.status;
          throw err;
        }
        if (path === '/api/sync') {
          // The Worker issues an eight-character code and its expiry. A proxy page can also return HTTP 200.
          const expires = typeof data?.expires === 'string' ? Date.parse(data.expires) : NaN;
          const serverTime = Date.parse(r.headers.get('date'));
          if (typeof data?.code !== 'string' || !/^[23456789ABCDEFGHJKMNPQRSTVWXYZ]{8}$/.test(data.code) ||
              !(expires > (Number.isFinite(serverTime) ? serverTime : Date.now()))) {
            throw Object.assign(new Error('The server did not return a usable transfer code. Your progress is still here. Try again.'), { status: r.status });
          }
        }
        return data;
      }),
  );
}
// navigator.onLine can read false while the network works (some in-app browsers and VPNs), so a code is always tried.
// A reply from the server (it has a status) is never an offline problem.
const SYNC_OFFLINE = 'You seem to be offline. Moving data with a code needs an internet connection.';
async function sendSync() {
  const actionId = startBackupAction();
  const backup = await currentBackup();
  if (actionId !== backupAction) return;
  if (!backup) return;
  if (!Object.keys(backup.data).length) {
    backupMessage('<p class="note">There is nothing saved in this browser yet.</p>');
    return;
  }
  if (Object.values(backup.data).some((value) => value.length > SYNC_SECTION_LIMIT) || JSON.stringify(backup).length > SYNC_BODY_LIMIT) {
    return backupMessage('<p class="note">Your saved progress exceeds the transfer code limit. Use Download backup to move the complete file.</p>');
  }
  backupMessage('<p class="note">Making a code…</p>');
  syncRequest('/api/sync', backup)
    .then((res) => {
      const code = res.code;
      const shown = code.slice(0, 4) + '-' + code.slice(4);
      const until = new Date(res.expires).toLocaleString(undefined, { weekday: 'short', hour: 'numeric', minute: '2-digit' });
      backupMessage(
        '<div class="note sync-result">Your code<div class="sync-code" aria-label="' +
          esc(code.split('').join(' ')) +
          '">' +
          esc(shown) +
          '</div>Enter it on the other device before ' +
          esc(until) +
        '. It works once. Data saved here after this moment is not included.</div>', actionId,
      );
    })
    .catch((err) => backupMessage('<p class="note">' + esc(!err.status && navigator.onLine === false ? SYNC_OFFLINE : err.message) + '</p>', actionId));
}
function receiveSync(raw, source = 'Data from your other device, sent ') {
  const code = String(raw || '').toUpperCase().replace(/[\s-]/g, '');
  if (code && code === restoreCode) return;
  const actionId = startBackupAction();
  if (code.length !== 8) {
    backupMessage('<p class="note">A code is 8 letters and numbers, like 4KQ7-M2XP.</p>');
    return;
  }
  restoreCode = code;
  backupMessage('<p class="note">Fetching your data…</p>');
  syncRequest('/api/sync/claim', { code })
    .then((parsed) => {
      if (actionId !== backupAction) return;
      try {
        previewBackup(parsed, source);
      } catch {
        restoreCode = '';
        backupMessage('<p class="note">What came back was not a Tama Atlas backup. Nothing was changed.</p>');
      }
    })
    .catch((err) => {
      if (actionId !== backupAction) return;
      restoreCode = '';
      backupMessage('<p class="note">' + esc(!err.status && navigator.onLine === false ? SYNC_OFFLINE : err.message) + '</p>');
    });
}
// www.tamaatlas.com sends visitors to tamaatlas.com, where the guide lives (the owner's decision, December 11, 2026).
// Browsers keep each address's saved data apart, so a visitor with progress saved at www is offered to bring it: a
// one-time code carries it, and tamaatlas.com opens My Tama with it ready to restore. A browser with nothing saved at
// www has already been sent on by account-boot.js.
const MAIN_SITE = 'https://tamaatlas.com';
const OLD_HOST = 'www.tamaatlas.com';
function goToMainSite() {
  location.replace(MAIN_SITE + location.pathname + location.search + location.hash);
}
function wwwMessage(html) {
  const box = document.getElementById('www-move-message');
  if (box) box.innerHTML = html;
}
function wwwOffer() {
  showSheet(
    'Tama Atlas lives at tamaatlas.com',
    '<p class="sheet-p">This address is closing. Your tracker, collection and games are saved in this browser for www.tamaatlas.com, and tamaatlas.com cannot see them. Bring them with you in one tap.</p>' +
      '<div class="tama-row">' +
      action('my-www-move', 'Move my progress', 'primary') +
      action('my-www-go', 'Go without it', 'bookmark') +
      '</div><div id="www-move-message" role="status"></div>' +
      '<p class="note">Moving stores a copy on the Tama Atlas server for a moment, as a code does, and deletes it when tamaatlas.com picks it up. If you use an account, sign in again on tamaatlas.com.</p>',
  );
}
async function wwwMove() {
  const backup = await currentBackup(wwwMessage);
  if (!backup) return;
  if (!Object.keys(backup.data).length) return goToMainSite();
  if (Object.values(backup.data).some((value) => value.length > SYNC_SECTION_LIMIT) || JSON.stringify(backup).length > SYNC_BODY_LIMIT)
    return wwwMessage(
      '<p class="note">Your progress is too big to move this way. Download a backup here, then on tamaatlas.com open <b>My Tama › Back up or move my data › Restore from a file</b>.</p><div class="tama-row">' +
        action('my-www-backup', 'Download backup', 'primary') +
        action('my-www-go', 'Go to tamaatlas.com', 'bookmark') +
        '</div>',
    );
  wwwMessage('<p class="note">Moving your progress…</p>');
  syncRequest('/api/sync', backup)
    .then((res) => location.replace(MAIN_SITE + '/?move=' + encodeURIComponent(res.code) + '#tama'))
    .catch((err) => wwwMessage('<p class="note">' + esc(!err.status && navigator.onLine === false ? SYNC_OFFLINE : err.message) + '</p>'));
}
// On tamaatlas.com, ?move=<code> fetches what www sent and asks before restoring it, in My Tama's data panel.
function receiveMove() {
  const params = new URLSearchParams(location.search);
  const code = params.get('move');
  if (!code) return;
  params.delete('move');
  const rest = params.toString();
  history.replaceState(history.state, '', location.pathname + (rest ? '?' + rest : '') + location.hash);
  if (state.view !== 'tama') location.hash = 'tama';
  const fold = document.querySelector('.tama-data');
  if (fold) {
    fold.open = true;
    fold.scrollIntoView({ block: 'start' });
  }
  receiveSync(code, 'Your progress from www.tamaatlas.com, sent ');
}
// Every deferred script, app.js included, has run and drawn the page by DOMContentLoaded.
document.addEventListener('DOMContentLoaded', () => {
  if (location.hostname === OLD_HOST) wwwOffer();
  else receiveMove();
});
document.addEventListener('submit', (e) => {
  if (e.target.matches && e.target.matches('[data-sync-form]')) {
    e.preventDefault();
    receiveSync(e.target.querySelector('.sync-input').value);
  }
});
function applyRestore() {
  if (!pendingRestore) return;
  const written = [];
  try {
    const changes = pendingRestore.map(([key, value]) => {
      const previous = localStorage.getItem(key);
      return { key, value, previous, growth: value.length - (previous?.length || 0) };
    }).filter((entry) => entry.value !== entry.previous);
    // Release space before growing other sections. Rollback frees that space in reverse order.
    for (const entry of changes.sort((a, b) => a.growth - b.growth)) {
      localStorage.setItem(entry.key, entry.value);
      written.push(entry);
    }
  } catch {
    let recovered = true;
    for (const { key, previous, value } of written.reverse()) {
      try {
        // Preserve a newer edit from another tab if it arrived during the restore.
        if (localStorage.getItem(key) !== value) recovered = false;
        else if (previous == null) localStorage.removeItem(key);
        else localStorage.setItem(key, previous);
      } catch { recovered = false; }
    }
    restorePrompt(recovered
      ? 'This browser could not save the backup. Your earlier data is unchanged. You can retry here.'
      : 'This browser stopped during the restore and could not recover every earlier value. Some saved sections may have changed. You can retry here.', true);
    return;
  }
  location.reload();
}
document.addEventListener('change', (e) => {
  if (e.target.matches && e.target.matches('[data-my-file]')) {
    readBackup(e.target.files[0]);
    e.target.value = '';
  }
});
