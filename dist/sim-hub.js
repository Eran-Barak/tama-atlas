'use strict';
// Shell simulators: the small part that every page loads. It knows which simulators exist, draws their
// cards and the shell picker, and fetches the simulators themselves (sim-data.js, sim-art.js, sim-core.js,
// sim-toys.js, sim-touch.js, sim.js, sim-games.js, sim-lab.js) the first time one is opened, so other pages do not pay for them.
const simHub = (() => {
  const SIM_KEY = 'paradise-sim-v1';
  const FILES = ['sim-data.js', 'sim-art.js', 'sim-core.js', 'sim-toys.js', 'sim-touch.js', 'sim.js', 'sim-games.js', 'sim-lab.js'];
  const LAB = { id: 'lab', name: 'My Lab', image: 'my-lab-tamagotchi' };
  const shells = () => [...MODELS, LAB];
  const shellOf = (id) => shells().find((m) => 'sim-' + m.id === id);
  const scripts = new Map();
  let preloaded = false;

  // Rows for the Fun zone's list of games, so search and links such as #fun/sim-pink work.
  GAMES.push(['sim', 'Shell simulators', 'Raise a Tama on a simulated shell, with the dial and three buttons.', ['simulator', 'virtual pet', 'device', 'raise', 'shell']]);
  for (const m of shells())
    GAMES.push([
      'sim-' + m.id,
      m.name + ' simulator',
      m.id === 'lab' ? 'Research, craft and garden on a simulated My Lab.' : 'Raise a Tama on a simulated ' + m.name + '.',
      ['simulator', 'shell', m.name.toLowerCase()],
    ]);

  function loadScript(file) {
    if (!scripts.get(file)) {
      // WebKit can reuse a failed preload for this URL, even after Try again.
      const src = scripts.has(file) ? file + '?retry' : file;
      scripts.set(file, new Promise((resolve, reject) => {
        const script = document.createElement('script');
        script.src = src;
        script.onload = resolve;
        script.onerror = () => {
          scripts.set(file, null);
          script.remove();
          reject(new Error(file));
        };
        document.head.appendChild(script);
      }));
    }
    return scripts.get(file);
  }
  // Zoom Arcade can use a visitor's stored graphics without loading the simulator game code.
  const loadData = () => loadScript(FILES[0]);
  async function loadArt() {
    await loadData();
    await loadScript(FILES[1]);
    await simArt.init();
  }
  async function load() {
    const art = loadArt();
    // Start the downloads together. The scripts below still run in dependency order,
    // and a failed script still stops execution until the visitor retries.
    if (!preloaded) {
      preloaded = true;
      for (const file of FILES.slice(1)) {
        if (scripts.has(file)) continue;
        const link = document.createElement('link');
        link.rel = 'preload';
        link.as = 'script';
        link.href = file;
        document.head.appendChild(link);
      }
    }
    await art;
    for (const file of FILES.slice(2)) await loadScript(file);
  }

  /* ---------- What each saved shell is up to, read straight from storage ---------- */
  function saved() {
    if (typeof TSIM !== 'undefined') {
      TSIM.refreshSaved();
      return TSIM.store;
    }
    try {
      const s = JSON.parse(localStorage.getItem(SIM_KEY) || 'null');
      return s && s.v === 1 ? s : null;
    } catch {
      return null;
    }
  }
  function stat(id, s = saved()) {
    if (id === 'sim') {
      const n = MODELS.filter((m) => s?.shells?.[m.id]?.boot > 0).length + (s?.lab?.boot ? 1 : 0);
      return n ? n + ' of 8 started' : '7 shells and My Lab';
    }
    const m = shellOf(id);
    if (!m) return '';
    if (m.id === 'lab') return s?.lab?.boot ? 'Researcher Lv. ' + (s.lab.level || 1) + ' · ' + (s.lab.log || []).length + ' found' : 'Research and craft';
    const g = s && s.shells && s.shells[m.id];
    if (g?.boot === 1) return 'Continue Egg Bang';
    if (!(g?.boot >= 2)) return (isPlanet(m.start) ? 'Start on ' : 'Start in ') + HABITATS[m.start].name;
    const t = g.tama;
    const who = !t ? 'No Tama' : t.stage === 'egg' ? 'Egg' : t.stage === 'dead' ? 'Tama Star' : ATLAS.names[t.id] ? ATLAS.names[t.id].name : 'Tama';
    return 'Lv. ' + (g.planet?.level || 0) + ' · ' + who;
  }
  const adults = () => {
    const s = saved();
    return s ? Object.values(s.shells || {}).reduce((n, g) => n + ((g.planet && g.planet.adults) || 0), 0) : 0;
  };
  const shot = (m, cls = '') => '<img class="' + cls + '" src="art/models/' + m.image + '.webp" alt="" loading="lazy" decoding="async">';
  function art(id) {
    if (id === 'sim') return '<i class="sim-screen lit"><b></b></i>';
    const m = shellOf(id);
    return m ? shot(m) : '';
  }

  /* ---------- Cards ---------- */
  // The card on the Fun page, under the Zoom Arcade card.
  function card() {
    return packed(
      'arc-open',
      'game',
      'sim',
      '<span class="arc-art art-sim" aria-hidden="true">' +
        art('sim') +
        '</span><span class="fun-daily-text"><b>Shell simulators</b><small>' +
        esc(stat('sim')) +
        '</small></span><span class="fun-cta">Play</span>',
      'zoom-card sim-card',
    );
  }
  // Two layouts, chosen by the visitor under Layout and remembered in this browser (ta-sim-layout, a display setting:
  // not progress, so not backed up or synced). Simple is the default and stays simple: each shell is its photo, its name
  // and one line on a plain card, as in Choose your model. The owner found the field landscapes behind the shells
  // cluttered, asked on December 11, 2026 for this list to be simple, then for the landscapes as a choice for visitors who
  // like them. In Simple add no field landscapes (habitatPreview), scenery, background pictures, colours per shell or extra
  // lines; keep Simple the default; ask the owner before changing how either layout looks (HANDOFF.md, "Choose your model
  // stays simple"). check_sim_picker_simple in tools/check-site.py enforces it. A started shell's line names its saved field.
  const LAYOUT_KEY = 'ta-sim-layout';
  let showFields = false;
  try { showFields = localStorage.getItem(LAYOUT_KEY) === 'fields'; } catch {}
  window.addEventListener('storage', (event) => {
    if (event.key === LAYOUT_KEY || event.key === null) showFields = event.newValue === 'fields';
  });
  function tile(m, save, fields = false) {
    const game = save?.shells?.[m.id];
    const field = m.fields?.includes(game?.field) ? game.field : m.start;
    const caption = game?.boot >= 2 && field ? HABITATS[field].name : '';
    // Field pictures: the shell in front of its starting or saved field's landscape (My Lab: its research grid).
    const picture = fields
      ? '<span class="sim-shot" style="' +
        toneVars('tile', m.tint || '#e9f6ff') +
        '" aria-hidden="true">' +
        (field ? habitatPreview(field) : '<span class="sim-research">' + ic('search') + '</span>') +
        shot(m, 'sim-product lit') +
        '</span>'
      : shot(m, 'sim-product');
    return packed(
      'sim-choose',
      'game',
      'sim-' + m.id,
      picture +
        '<span class="sim-caption"><strong>' +
        esc(m.name) +
        '</strong><em>' +
        esc(stat('sim-' + m.id, save)) +
        (caption ? ' · ' + esc(caption) : '') +
        '</em></span>',
      'sim-tile',
    );
  }
  function grid(save, fields) {
    return (
      '<div class="sim-grid' + (fields ? ' is-fields' : '') + '">' + shells().map((m) => tile(m, save, fields)).join('') + '</div>'
    );
  }
  function layoutChoice(fields) {
    const pick = (value, label) =>
      packed('sim-layout', 'layout', value, label, 'choice' + ((value === 'fields') === fields ? ' active' : ''), selected((value === 'fields') === fields));
    return (
      '<div class="route-tabs sim-layout" role="group" aria-label="Layout"><span class="sim-layout-label" aria-hidden="true">Layout</span>' +
      pick('simple', 'Simple') +
      pick('fields', 'Field pictures') +
      '</div>'
    );
  }
  // A new layout redraws the cards in place, so the pressed button keeps focus and the sheet keeps its scroll.
  function setLayout(value) {
    showFields = value === 'fields';
    try {
      if (showFields) localStorage.setItem(LAYOUT_KEY, 'fields');
      else localStorage.removeItem(LAYOUT_KEY);
    } catch {}
    const box = sheetBody.querySelector('.sim-pick');
    if (!box) return;
    box.querySelector('.sim-grid').outerHTML = grid(saved(), showFields);
    for (const b of box.querySelectorAll('.sim-layout [data-layout]')) {
      const on = (b.dataset.layout === 'fields') === showFields;
      b.classList.toggle('active', on);
      b.setAttribute('aria-pressed', String(on));
    }
  }
  function picker() {
    // Flush the device before reading its card. Back replaces the sheet without firing dialog.close.
    if (typeof tamaSim !== 'undefined') tamaSim.unmount();
    if (typeof tamaLab !== 'undefined') tamaLab.unmount();
    const save = saved(), fields = showFields;
    showSheet(
      'Shell simulators',
      '<div class="arc sim-pick" data-game="sim">' +
        layoutChoice(fields) +
        grid(save, fields) +
        packed('sim-choose', 'game', 'sim-purple',
          '<img src="art/models/purple-sky-takepara-shinako.webp" alt="" width="40" height="40">' +
          '<span><strong>TAKEPARA &amp; SHINAKO</strong><small>Play with your Purple Sky save</small></span>' + ic('play'), 'sim-edition', 'data-edition="shinako"') +
        packPanel() +
        more(
          'About the simulators',
          '<p>Each shell keeps its own Tama. Turn the dial to zoom. Use A for the menu, B to choose and C to go back.</p><p>These are unofficial fan simulators. They follow the growth charts, food cells, care levels, unlocks and minigame patterns in this guide. Where nobody has published a number (how fast a Kid gets hungry, for example) the simulator uses a stand-in and says so.</p><p>My Lab sends crafted toys to the seven shells, one way, as the real one does. Two different shells can meet for a Playdate from the Space view.</p>',
        ) +
        '</div>',
    );
    // Find out whether a pack is already loaded, and say so on the fold.
    load()
      .then(paintPacks)
      .catch(() => {});
  }

  function changedElsewhere(id, edition) {
    picker();
    const note = document.createElement('p');
    note.className = 'arc-status';
    note.setAttribute('role', 'status');
    note.textContent = shellOf(id).name + ' changed in another tab. Select it to continue from the latest save.';
    sheetBody.querySelector('.sim-grid').before(note);
    const selector = edition ? '.sim-edition' : '.sim-tile[data-game="' + id + '"]';
    sheetBody.querySelector(selector).focus();
  }

  /* ---------- Sprite packs ---------- */
  // The simulators can show the device's own graphics from a sprite pack the visitor already has.
  // It is read on the visitor's device and stays there.
  function packState(fw) {
    if (typeof simArt === 'undefined') return 'Guide graphics';
    // A pack loaded before the simulators learned to use more of the zip is topped up by loading the zip again.
    const stale = (f) => simArt.packReady(f) && simArt.missing(f) > 0;
    const kept = !simArt.usingPack() && packKept();
    if (fw) {
      if (!simArt.packReady(fw)) return simArt.storedCount(fw) ? 'Guide graphics · incomplete collection' : 'Guide graphics';
      return kept ? 'Guide graphics · pack kept' : 'Device graphics' + (stale(fw) ? ' · load the zip again for new parts' : '');
    }
    const n = simArt.packCount();
    if (!n) return simArt.storedCount() ? 'Guide graphics · incomplete collection' : 'Guide graphics';
    if (kept) return 'Guide graphics · pack kept';
    return 'Device graphics · ' + n + ' of 5 sets' + (simArt.FWS.some(stale) ? ' · load the zip again for new parts' : '');
  }
  // The five collections in the zip, by the shells that use them.
  const PACK_SETS = [
    ['water', 'Original'],
    ['jade', 'Jade'],
    ['tropical', 'Tropics'],
    ['neon', 'Neon'],
    ['mylab', 'My Lab'],
  ];
  function packPills() {
    return PACK_SETS.map(([fw, name]) => {
      const ready = typeof simArt !== 'undefined' && simArt.packReady(fw),
        part = !ready && typeof simArt !== 'undefined' && simArt.storedCount(fw) > 0,
        state = ready ? 'ready' : part ? 'part' : 'none';
      return (
        '<li class="ts-pill is-' + state + '" data-fw="' + fw + '"><span aria-hidden="true">' + (ready ? '✓' : part ? '◐' : '·') + '</span>' + name +
        '<span class="sr-only">: ' + (ready ? 'ready' : part ? 'partly loaded' : 'not loaded') + '</span></li>'
      );
    }).join('');
  }
  // A pack is kept in this browser: offer the other look without removing it.
  const packKept = () => typeof simArt !== 'undefined' && (simArt.storedCount() > 0 || simArt.packCount() > 0);
  const switchLabel = () => (simArt.usingPack() ? 'Switch to Guide graphics' : 'Switch to Device graphics');
  function packPanel(fw = '') {
    return (
      '<details class="more ts-pack" data-fw="' +
      fw +
      '"' +
      // On the picker the fold starts open until a pack is loaded, so the offer is seen once.
      (!fw && (typeof simArt === 'undefined' || !simArt.packCount()) ? ' open' : '') +
      '><summary>' +
      ic('image') +
      '<span>Graphics: <b class="ts-pack-state">' +
      esc(packState(fw)) +
      '</b></span></summary><div class="more-body">' +
      facts([
        ['image', 'Have the <b>Paradise Sprite Browser</b> zip? Load it to play with the device’s own graphics.'],
        ...(!fw || fw === 'water' ? [['play', 'Pink Land, Blue Water and Purple Sky share one collection. Zoom Arcade also uses its pictures for food, care and travel.']] : []),
        ['check', 'It is read on this device and <b>never uploaded</b>.'],
      ]) +
      '<ul class="ts-pills" aria-label="Collections in this browser">' +
      packPills() +
      '</ul>' +
      '<div class="ts-pack-row"><label class="primary ts-file">Load sprite pack<input type="file" accept=".zip,application/zip,application/x-zip-compressed" class="ts-file-input" aria-label="Load a sprite pack zip from this device"></label>' +
      action('sim-pack-use', packKept() ? switchLabel() : 'Switch to Guide graphics', 'soft-button ts-pack-use', packKept() ? '' : ' hidden') +
      action('sim-pack-clear', 'Remove pack', 'text-link', typeof simArt !== 'undefined' && simArt.storedCount() ? '' : 'hidden') +
      '</div><div class="ts-pack-progress" role="progressbar" aria-label="Copying sprites" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0" hidden><span></span></div>' +
      '<p class="ts-pack-note" role="status"></p></div></details>'
    );
  }
  function paintPacks() {
    const kept = packKept();
    document.querySelectorAll('.ts-pack').forEach((el) => {
      el.querySelector('.ts-pack-state').textContent = packState(el.dataset.fw);
      el.querySelector('[data-action="sim-pack-clear"]').hidden = !simArt.storedCount();
      const pills = el.querySelector('.ts-pills');
      if (pills) pills.innerHTML = packPills();
      const use = el.querySelector('.ts-pack-use');
      if (use) {
        use.hidden = !kept;
        if (kept) use.textContent = switchLabel();
      }
    });
  }
  // The bar under the buttons while a zip is copied in: pct 0-100, or null to hide it.
  function packProgress(pct) {
    document.querySelectorAll('.ts-pack-progress').forEach((el) => {
      el.hidden = pct === null;
      if (pct === null) return;
      el.setAttribute('aria-valuenow', String(pct));
      el.style.setProperty('--pct', pct + '%');
    });
  }
  const packNote = (text) => {
    document.querySelectorAll('.ts-pack-note').forEach((el) => (el.textContent = text));
    broadcast(text);
  };
  document.addEventListener('change', (e) => {
    const input = e.target.closest('.ts-file-input');
    if (!input || !input.files || !input.files[0]) return;
    const file = input.files[0];
    packNote('Opening ' + file.name + '…');
    packProgress(0);
    load()
      .then(() =>
        simArt.importZip(file, (done, total) => {
          const pct = Math.round((done / total) * 100);
          packProgress(pct);
          document.querySelectorAll('.ts-pack-note').forEach((el) => (el.textContent = 'Copying sprites… ' + pct + '%'));
        }),
      )
      .then((res) => {
        // A freshly loaded pack is shown at once, even if the guide graphics were chosen before.
        if (!simArt.usingPack()) simArt.setUsePack(true);
        const ready = shells().filter((m) => res.packs.includes(m.id === 'lab' ? 'mylab' : TSIM.SHELLS[m.id].fw));
        const devices = ready.length === shells().length ? 'all seven shells and My Lab' : ready.map((m) => m.name).join(', ');
        const status = devices ? 'Device graphics are ready for ' + devices + '.' : 'Load the complete Paradise Sprite Browser zip to use device graphics.';
        packNote(res.files.toLocaleString() + (res.files === 1 ? ' sprite saved' : ' sprites saved') + ' on this device. ' + status);
        paintPacks();
      })
      .catch((err) => packNote(err && err.message ? err.message : 'That file could not be read.'))
      .finally(() => {
        packProgress(null);
        input.value = '';
      });
  });
  function click(a) {
    if (a.dataset.action === 'sim-choose') {
      const id = a.dataset.game, scroll = sheet.scrollTop;
      const selector = a.matches('.sim-edition') ? '.sim-edition' : '.sim-tile[data-game="' + id + '"]';
      sheetHistory.push({ restore() {
        picker();
        restoreSheetFocus(sheetBody.querySelector(selector), scroll);
      } });
      return openGame(id, a.dataset.edition);
    }
    if (a.dataset.action === 'sim-layout') return setLayout(a.dataset.layout);
    if (a.dataset.action === 'sim-pack-use')
      return load()
        .then(() => {
          simArt.setUsePack(!simArt.usingPack());
          paintPacks();
          packNote(simArt.usingPack() ? 'Device graphics on. The pack is read from this browser.' : 'Guide graphics on. Your sprite pack stays in this browser.');
        })
        .catch(() => {});
    if (a.dataset.action === 'sim-pack-clear')
      load()
        .then(() => simArt.clearPacks())
        .then(() => {
          packNote('Sprite pack removed. The simulators are back to guide graphics.');
          paintPacks();
        })
        .catch(() => packNote('The saved graphics could not be removed. Try again.'));
  }

  /* ---------- Opening ---------- */
  // edition: a special-edition case on its shell's save, such as 'shinako' on Purple Sky.
  function open(id, edition = '') {
    if (id === 'sim') return picker();
    const m = shellOf(id);
    if (!m) return;
    // The sheet opens at once; the simulator moves in when its files have arrived.
    showSheet((edition === 'shinako' ? 'TAKEPARA & SHINAKO' : m.name) + ' simulator', '<div class="arc ts-wait" data-game="' + id + '"><p class="arc-status" role="status">Starting the simulator…</p></div>');
    const pending = sheetBody.querySelector('.ts-wait');
    load()
      .then(() => {
        if (!sheet.open || !pending.isConnected) return;
        if (m.id === 'lab') tamaLab.open();
        else tamaSim.open(m.id, edition || '');
        paintPacks();
      })
      .catch(() => {
        if (!sheet.open || !pending.isConnected) return;
        pending.querySelector('.arc-status').textContent = 'The simulator couldn’t finish loading. Check your connection.';
        pending.insertAdjacentHTML('beforeend', packed('arc-open', 'game', id, 'Try again', 'primary'));
      });
  }

  /* ---------- Room for the screen ---------- */
  // How large a simulator's screen may be inside the sheet, as [width, height] in CSS pixels.
  // fold.css decides the layout and says so in custom properties on the simulator's root:
  //   --ts-pages: 2   a sideways, short screen: the sheet opens as two pages and the screen has the left
  //                   page to itself, from the top of the sheet to the bottom (--ts-pad is its plate's rim);
  //   --ts-reserve    a short upright screen: the height the sheet needs besides the screen.
  // With neither, the usual layout applies and `reserve` is the height kept for the dial, the buttons and
  // the lines under the device.
  function room(root, reserve) {
    const look = getComputedStyle(root),
      limit = parseFloat(getComputedStyle(sheet).maxHeight) || window.innerHeight * 0.9;
    if (look.getPropertyValue('--ts-pages').trim() === '2') {
      const rim = 2 * (parseFloat(look.getPropertyValue('--ts-pad')) || 13),
        box = getComputedStyle(root.parentElement);
      return [(root.clientWidth - (parseFloat(look.columnGap) || 0)) / 2 - rim, limit - 2 - parseFloat(box.paddingTop) - parseFloat(box.paddingBottom) - rim];
    }
    return [root.clientWidth - 44, limit - (parseFloat(look.getPropertyValue('--ts-reserve')) || reserve)];
  }

  return { open, changedElsewhere, stat, art, card, adults, packPanel, paintPacks, click, load, loadData, loadArt, shells, room };
})();
