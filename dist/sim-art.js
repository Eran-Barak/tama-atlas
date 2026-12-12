'use strict';
// Pictures for the shell simulators (sim.js, sim-lab.js). Loaded only when a simulator is opened.
//
// There are two looks:
// 1. Device graphics. The real sprites, read from a sprite pack that the visitor loads from their own
//    copy of the "Paradise Sprite Browser" zip. They are kept in this browser only (IndexedDB) and are
//    never uploaded. sim-data.js says which sprite plays which part. If the site itself ever carries
//    packs under art/sim/ (see HANDOFF.md), they are used the same way.
// 2. Guide graphics. With no pack, the simulators draw themselves: the guide's own character and food
//    pictures plus simple shapes painted here. Any part a pack lacks also falls back to these.
const simArt = (() => {
  const DB_NAME = 'tama-atlas-sprites',
    STORE = 'png',
    FWS = ['water', 'jade', 'tropical', 'neon', 'mylab'];
  let catalogCount = 0, packWrite = Promise.resolve();
  const have = Object.fromEntries(FWS.map((fw) => [fw, new Set()]));
  const need = {};
  let db = null,
    bundled = null, // { water: true, … } when the site serves packs itself
    ready = null;
  const cache = new Map(); // key -> { img, ok }
  const liteCache = new Map();
  const motionPreference = typeof matchMedia === 'function' ? matchMedia('(prefers-reduced-motion: reduce)') : null;
  // Decorative layers may hold a still pose. The simulator keeps its own game clock and input timing.
  const sceneryTime = (t) => motionPreference && motionPreference.matches ? 0 : t;
  const listeners = new Set();

  /* ---------- Small helpers ---------- */
  const mk = (w, h) => {
    const cv = document.createElement('canvas');
    cv.width = Math.max(1, w);
    cv.height = Math.max(1, h);
    const c = cv.getContext('2d');
    c.imageSmoothingEnabled = false;
    return { cv, c };
  };
  const keyOf = (fw, pack, id, pal) => fw + '|' + pack + '|' + id + '|' + pal;
  const pathOf = (fw, pack, id, pal) => 'extracted/' + fw + '/' + pack + '/sprite_' + String(id).padStart(4, '0') + '_p' + String(pal).padStart(3, '0') + '.png';

  /* ---------- What a firmware collection needs from a pack ---------- */
  function neededFiles(fw) {
    if (need[fw]) return need[fw];
    const F = SIM_DATA.fw[fw],
      out = new Map();
    const add = (id, pal = 0, pack = 'main') => {
      if (id === null || id === undefined) return;
      out.set(keyOf(fw, pack, id, pal), pathOf(fw, pack, id, pal));
    };
    for (const [g0] of Object.values(F.chars)) for (let i = 0; i < 6; i++) add(g0 + i);
    for (const [role, id] of Object.entries(F.roles)) for (const pal of SIM_DATA.pals[role] || [0]) add(id, pal);
    for (const f of Object.values(F.fields || {})) {
      for (const k of ['bg', 'map', 'wide', 'hunt', 'fc', 'planet', 'walk']) (f[k] || []).forEach((id) => add(id));
      for (const k of ['face', 'egg', 'cell', 'hatch']) add(f[k]);
    }
    Object.values(F.foods || {}).forEach((id) => add(id));
    for (const k of ['spray', 'mats', 'potions', 'rooms']) (F[k] || []).forEach((id) => add(id));
    Object.values(F.labfields || {}).forEach((id) => add(id));
    for (const [, pack, id] of F.craft || []) for (let pal = 0; pal < 10; pal++) add(id, pal, pack);
    need[fw] = out;
    return out;
  }

  /* ---------- Storage in this browser ---------- */
  function openDb() {
    return new Promise((resolve) => {
      try {
        const req = indexedDB.open(DB_NAME, 1);
        req.onupgradeneeded = () => req.result.createObjectStore(STORE);
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => resolve(null);
        req.onblocked = () => resolve(null);
      } catch {
        resolve(null);
      }
    });
  }
  const tx = (mode) => db.transaction(STORE, mode).objectStore(STORE);
  const wait = (req) =>
    new Promise((resolve, reject) => {
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  function init() {
    if (ready) return ready;
    ready = (async () => {
      db = await openDb();
      if (db) {
        try {
          const keys = await wait(tx('readonly').getAllKeys());
          for (const k of keys) {
            const fw = String(k).split('|')[0];
            if (FWS.includes(fw) && neededFiles(fw).has(k)) have[fw].add(k);
          }
        } catch {
          /* storage blocked: guide graphics only */
        }
      }
      // Packs carried by the site itself, if any. A missing file is the normal case.
      try {
        const r = await fetch('art/sim/index.json', { cache: 'no-cache' });
        if (r.ok && (r.headers.get('content-type') || '').includes('json')) bundled = await r.json();
      } catch {
        /* none */
      }
      try {
        if (navigator.storage && navigator.storage.persist && packCount()) navigator.storage.persist();
      } catch {
        /* optional */
      }
    })();
    return ready;
  }
  // A pack counts as loaded when it holds nearly all the files that firmware needs.
  const packReady = (fw) => !!(bundled && bundled[fw]) || have[fw].size >= neededFiles(fw).size * 0.9;
  // The visitor can keep a pack and still choose the guide graphics. The choice lives with the simulator settings in
  // paradise-sim-v1 (set.usePack), so it needs no storage key of its own; a missing value means device graphics.
  // A direct Arcade visit loads only the art module. Read that save once, outside the drawing loop.
  let storedPreference;
  globalThis.addEventListener?.('storage', (event) => {
    if (event.key !== 'paradise-sim-v1' && event.key !== null) return;
    const previous = typeof TSIM === 'undefined' ? storedPreference : usingPack();
    storedPreference = undefined;
    if (typeof TSIM !== 'undefined') TSIM.refreshSaved();
    if (previous !== undefined && previous !== usingPack()) tellAll();
  });
  function usingPack() {
    if (typeof TSIM !== 'undefined') return TSIM.store.set.usePack !== false;
    if (storedPreference !== undefined) return storedPreference;
    try {
      const raw = JSON.parse(localStorage.getItem('paradise-sim-v1') || 'null');
      storedPreference = !(raw && raw.set && raw.set.usePack === false);
    } catch {
      storedPreference = true;
    }
    return storedPreference;
  }
  const has = (fw) => usingPack() && packReady(fw);
  const packCount = () => FWS.filter(packReady).length;
  // Sprites kept in this browser, for one collection or all of them.
  const storedCount = (fw) => (fw ? have[fw].size : FWS.reduce((n, f) => n + have[f].size, 0));
  // Parts a stored pack lacks, for example after the simulators learned to use more of the zip.
  const missing = (fw) => (bundled && bundled[fw] ? 0 : Math.max(0, neededFiles(fw).size - have[fw].size));
  const tellAll = () =>
    listeners.forEach((fn) => {
      try {
        fn();
      } catch {
        /* a listener must not break loading */
      }
    });
  function changed() {
    cache.clear();
    fonts.device = null;
    tellAll();
  }
  // Switching keeps the pack and the sprites already read, so turning device graphics back on is immediate.
  function setUsePack(on) {
    on = !!on;
    storedPreference = on;
    if (typeof TSIM !== 'undefined') {
      TSIM.store.set.usePack = on;
      TSIM.save();
    } else {
      try {
        const raw = JSON.parse(localStorage.getItem('paradise-sim-v1') || 'null');
        if (raw && raw.v === 1) {
          raw.set = Object.assign({}, raw.set, { usePack: on });
          localStorage.setItem('paradise-sim-v1', JSON.stringify(raw));
        }
      } catch {
        /* storage blocked: the choice lasts until the page closes */
      }
    }
    tellAll();
  }

  /* ---------- Reading the zip (a few thousand small files out of ~100 MB, without loading it whole) ---------- */
  const u16 = (v, o) => v.getUint16(o, true),
    u32 = (v, o) => v.getUint32(o, true);
  async function zipIndex(file) {
    const tail = Math.min(file.size, 70000);
    const tb = new DataView(await file.slice(file.size - tail).arrayBuffer());
    let eocd = -1;
    for (let i = tb.byteLength - 22; i >= 0; i--)
      if (u32(tb, i) === 0x06054b50) {
        eocd = i;
        break;
      }
    if (eocd < 0) throw new Error('That file is not a zip.');
    let count = u16(tb, eocd + 10),
      size = u32(tb, eocd + 12),
      offset = u32(tb, eocd + 16);
    if (count === 0xffff || offset === 0xffffffff) {
      // Zip64: the real numbers sit in a second record just before this one.
      const loc = eocd - 20;
      if (loc < 0 || u32(tb, loc) !== 0x07064b50) throw new Error('This zip is too large to read here.');
      const at = Number(tb.getBigUint64(loc + 8, true));
      const rec = new DataView(await file.slice(at, at + 56).arrayBuffer());
      count = Number(rec.getBigUint64(32, true));
      size = Number(rec.getBigUint64(40, true));
      offset = Number(rec.getBigUint64(48, true));
    }
    const cd = new DataView(await file.slice(offset, offset + size).arrayBuffer());
    const dec = new TextDecoder();
    const index = new Map();
    let p = 0;
    for (let i = 0; i < count && p + 46 <= cd.byteLength; i++) {
      if (u32(cd, p) !== 0x02014b50) break;
      const method = u16(cd, p + 10),
        csize = u32(cd, p + 20),
        nlen = u16(cd, p + 28),
        xlen = u16(cd, p + 30),
        clen = u16(cd, p + 32),
        lho = u32(cd, p + 42);
      const name = dec.decode(new Uint8Array(cd.buffer, cd.byteOffset + p + 46, nlen));
      const cut = name.indexOf('extracted/');
      if (cut >= 0 && name.endsWith('.png')) index.set(name.slice(cut), { method, csize, lho, nlen });
      else if (name === 'catalog.js' || name.endsWith('/catalog.js')) index.set('catalog.js', { method, csize, lho, nlen });
      p += 46 + nlen + xlen + clen;
    }
    return index;
  }
  async function zipRead(file, e) {
    // The local header repeats the name and may carry extra bytes; read generously, then cut exactly.
    const guess = 30 + e.nlen + 96;
    let buf = await file.slice(e.lho, e.lho + guess + e.csize).arrayBuffer();
    const v = new DataView(buf);
    if (u32(v, 0) !== 0x04034b50) throw new Error('Damaged zip entry.');
    const start = 30 + u16(v, 26) + u16(v, 28);
    if (start + e.csize > buf.byteLength) buf = await file.slice(e.lho, e.lho + start + e.csize).arrayBuffer();
    const data = buf.slice(start, start + e.csize);
    if (e.method === 0) return data;
    if (e.method === 8 && window.DecompressionStream) {
      const stream = new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
      return await new Response(stream).arrayBuffer();
    }
    throw new Error('This zip uses a compression this browser cannot open.');
  }
  // Opening a second picker (or removing the pack) must finish after the previous local write.
  function queuePackWrite(fn) {
    const next = packWrite.then(fn);
    packWrite = next.catch(() => {});
    return next;
  }
  function commitPngs(write) {
    return new Promise((resolve, reject) => {
      const store = tx('readwrite'), transaction = store.transaction;
      transaction.oncomplete = resolve;
      transaction.onabort = () => reject(transaction.error || new Error('The sprite pack could not be saved on this device.'));
      try {
        write(store);
      } catch (err) {
        transaction.abort();
        reject(err);
      }
    });
  }
  // Copy the sprites the simulators use out of the visitor's zip into this browser. Nothing leaves the device.
  function importZip(file, onProgress = () => {}) {
    return queuePackWrite(() => readPack(file, onProgress));
  }
  async function readPack(file, onProgress) {
    await init();
    if (!db) throw new Error('This browser is blocking storage, so a sprite pack cannot be kept. Private windows often do this.');
    const index = await zipIndex(file);
    let records = 0;
    if (index.has('catalog.js')) {
      try {
        const raw = new TextDecoder().decode(await zipRead(file, index.get('catalog.js'))),
          j0 = raw.indexOf('{'),
          j1 = raw.lastIndexOf('}');
        if (j0 >= 0 && j1 > j0) records = (JSON.parse(raw.slice(j0, j1 + 1)).records || []).length || 0;
      } catch {
        /* catalog.js is optional metadata in Paradise-Sprite-Browser.zip */
      }
    }
    const jobs = [];
    for (const fw of FWS) for (const [key, path] of neededFiles(fw)) if (index.has(path)) jobs.push([fw, key, index.get(path)]);
    if (!jobs.length) throw new Error('No Paradise sprites were found in that zip. It should contain an "extracted" folder.');
    // Keep only the matched PNGs until the zip is decoded. One transaction preserves the previous
    // pack if a later sprite is unreadable or this device runs out of storage during the write.
    const pngs = [];
    // The sprites sit in runs inside the zip. Reading a run in one go (up to 4 MB, skipping small gaps) takes a few
    // hundred reads where one read per sprite would take several thousand; phones read a large file slowly per call.
    jobs.sort((a, b) => a[2].lho - b[2].lho);
    const endOf = (e) => e.lho + 30 + e.nlen + 96 + e.csize;
    for (let i = 0; i < jobs.length; ) {
      const start = jobs[i][2].lho;
      let end = endOf(jobs[i][2]),
        j = i + 1;
      while (j < jobs.length && jobs[j][2].lho - end <= 131072 && endOf(jobs[j][2]) - start <= 4194304) end = Math.max(end, endOf(jobs[j++][2]));
      const buf = await file.slice(start, Math.min(file.size, end)).arrayBuffer(),
        v = new DataView(buf);
      for (; i < j; i++) {
        const [, , e] = jobs[i],
          at = e.lho - start;
        let data = null;
        if (at + 30 <= buf.byteLength && u32(v, at) === 0x04034b50) {
          const from = at + 30 + u16(v, at + 26) + u16(v, at + 28);
          if (from + e.csize <= buf.byteLength) {
            data = buf.slice(from, from + e.csize);
            if (e.method === 8 && window.DecompressionStream)
              data = await new Response(new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer();
            else if (e.method !== 0) throw new Error('This zip uses a compression this browser cannot open.');
          }
        }
        if (!data) data = await zipRead(file, e); // a local header that did not fit the run
        const png = new DataView(data);
        if (png.byteLength < 24 || png.getUint32(0) !== 0x89504e47 || png.getUint32(4) !== 0x0d0a1a0a || png.getUint32(12) !== 0x49484452)
          throw new Error('A sprite in this zip is not a readable PNG. Your previously saved graphics are still available.');
        // Keep the existing ArrayBuffer format. Writing thousands of individual Blob handles in a
        // single WebKit transaction exceeds its backing-file limit on the full five-collection zip.
        pngs.push(data);
        if (pngs.length % 40 === 0 && pngs.length < jobs.length) onProgress(pngs.length, jobs.length);
      }
    }
    await commitPngs((store) => jobs.forEach(([, key], i) => store.put(pngs[i], key)));
    for (const [fw, key] of jobs) have[fw].add(key);
    catalogCount = records;
    onProgress(jobs.length, jobs.length);
    try {
      if (navigator.storage && navigator.storage.persist) navigator.storage.persist();
    } catch {
      /* optional */
    }
    changed();
    return { files: jobs.length, packs: FWS.filter(packReady) };
  }
  function clearPacks() {
    return queuePackWrite(async () => {
      await init();
      if (db) await commitPngs((store) => store.clear());
      FWS.forEach((fw) => have[fw].clear());
      catalogCount = 0;
      changed();
    });
  }

  /* ---------- Loading one sprite sheet ---------- */
  function load(fw, pack, id, pal) {
    const key = keyOf(fw, pack, id, pal);
    let e = cache.get(key);
    if (e) return e;
    e = { img: null, ok: false, miss: false };
    cache.set(key, e);
    const show = (src, revoke) => {
      const img = new Image();
      img.onload = () => {
        e.img = img;
        e.ok = true;
        if (revoke) URL.revokeObjectURL(src);
      };
      img.onerror = () => {
        e.miss = true;
        if (revoke) URL.revokeObjectURL(src);
      };
      img.src = src;
    };
    if (bundled && bundled[fw]) show('art/sim/' + pathOf(fw, pack, id, pal).slice(10));
    else if (db && have[fw].has(key))
      wait(tx('readonly').get(key))
        .then((buf) => (buf ? show(URL.createObjectURL(new Blob([buf], { type: 'image/png' })), true) : (e.miss = true)))
        .catch(() => (e.miss = true));
    else e.miss = true;
    return e;
  }

  /* ---------- Guide graphics: small pictures painted here ---------- */
  // prettier-ignore
  const ICONS = {
    heart: ['.rr.rr.', 'rRRrRRr', 'rRRRRRr', 'rRRRRRr', '.rRRRr.', '..rRr..', '...r...'],
    star: ['...y...', '..yYy..', 'yyYYYyy', '.yYYYy.', '.yYyYy.', 'yy...yy'],
    note: ['..ppp', '..p.p', '..p.p', '.pp.p', 'ppp.p', '.p.pp', '...pp'],
    drop: ['..b..', '..b..', '.bBb.', 'bBBBb', 'bBBBb', '.bbb.'],
    z: ['kkkk', '..k.', '.k..', 'kkkk'],
    bolt: ['..yy', '.yy.', 'yyyy', '.yy.', 'yy..', 'y...'],
    skull: ['.kkk.', 'kwkwk', 'kkkkk', '.kwk.', '.k.k.'],
    spiral: ['.nnnn.', 'n....n', 'n.nn.n', 'n.n..n', 'n.nnn.', 'n.....', '.nnnn.'],
    rice: ['..ww..', '.wwww.', 'wwwwww', 'wkkkkw', 'wkkkkw', '.wwww.'],
    sun: ['o..o..o', '.ooooo.', '.oOOOo.', 'ooOOOoo', '.oOOOo.', '.ooooo.', 'o..o..o'],
    leaf: ['....gg', '..gGGg', '.gGGGg', 'gGGGg.', 'gGGg..', 'kgg...'],
    bubble: ['.bbb.', 'bw..b', 'b...b', 'b...b', '.bbb.'],
    cloud: ['..ww...', '.wwwww.', 'wwwwwww', 'wwwwwww', '.wwwww.'],
    poop: ['...n...', '..nNn..', '..nNNn.', '.nNNNn.', 'nNNNNNn', 'nnnnnnn'],
    egg: ['..www..', '.wwwww.', 'wwwwwww', 'wcwcwcw', 'wwwwwww', '.wwwww.'],
    cup: ['c.....c', 'cCCCCCc', 'cCCCCCc', '.cCCCc.', '.cCCCc.', '..ccc..'],
    cone: ['.ppp.', 'pPPPp', 'pPPPp', 'ooooo', '.ooo.', '..o..'],
    gift: ['..r.r..', 'rrrrrrr', 'gggrggg', 'gggrggg', 'gggrggg', 'ggggggg'],
    cake: ['...r...', '.wwwww.', 'wpwpwpw', 'wwwwwww', 'ooooooo'],
    flag: ['kfff', 'kfff', 'kfff', 'k...', 'k...', 'k...'],
    arrow: ['..k...', '.kk...', 'kkkkkk', 'kkkkkk', '.kk...', '..k...'],
    up: ['..k..', '.kkk.', 'kkkkk', '..k..', '..k..'],
    lock: ['.kkk.', 'k...k', 'yyyyy', 'yykyy', 'yyyyy'],
    coin: ['.yyy.', 'yYkYy', 'yYkYy', 'yYkYy', '.yyy.'],
    bag: ['.y.y.', '.yyy.', 'yYYYy', 'yYkYy', 'yYYYy', '.yyy.'],
    cross: ['r...r', '.r.r.', '..r..', '.r.r.', 'r...r'],
    q: ['.ooo.', 'o...o', '...o.', '..o..', '.....', '..o..'],
    excl: ['.r.', '.r.', '.r.', '.r.', '...', '.r.'],
    germ: ['k.k.k.k', '.kkkkk.', 'kkwkwkk', '.kkkkk.', 'kkkrkkk', '.kkkkk.', 'k.k.k.k'],
    shield: ['.ooooo.', 'oyyyyyo', 'oykykyo', 'oyyyyyo', '.oyyyo.', '..ooo..'],
    bot: ['...k...', '..www..', '.wwwww.', 'wwkwkww', 'wwwwwww', 'wwooowW', '.wwwww.', '.k...k.'],
    wisp: ['..kkk..', '.kkkkk.', 'kkykykk', 'kkkkkkk', 'kkkkkkk', 'k.kkk.k', '..k.k..'],
    wing: ['..www..', '.wyyyw.', 'wwyyyww', 'w.www.w', '..w.w..'],
    rocket: ['..w..', '.wbw.', '.www.', 'rwwwr', 'r.o.r'],
    rock: ['.nnn.', 'nNNnn', 'nNnNn', 'nnNnn', '.nnn.'],
    glove: ['.rrr.', 'rRRRr', 'rRRRr', 'rRRr.', '.ww..'],
    ufo: ['...ccc...', '..cCCCc..', 'ppppppppp', 'pypypypyp', '.ppppppp.'],
    bottle: ['.ww.', '.pp.', 'wwww', 'wccw', 'wccw', 'wwww'],
    card: ['bbbbb', 'bwwwb', 'bwcwb', 'bwwwb', 'bbbbb'],
    box: ['nnnnnn', 'nNNNNn', 'nNNNNn', 'nNNNNn', 'nnnnnn'],
    broom: ['....n', '...n.', '..n..', '.yy..', 'yyy..', 'yy...'],
    dot: ['.ww.', 'wwww', 'wwww', '.ww.'],
    bowl: ['.w.w.w.', '..w.w..', 'rrrrrrr', 'rRRRRRr', '.rRRRr.', '..rrr..'],
    bun: ['.ooooo.', 'oOOOOOo', 'ggggggg', 'nnnnnnn', 'oOOOOOo', '.ooooo.'],
    sandwich: ['wwwwwww', 'WWWWWWW', 'ggggggg', 'rrrrrrr', 'yyyyyyy', 'WWWWWWW', 'wwwwwww'],
    cutlet: ['..nnn..', '.nrRRn.', 'nrRRRRn', 'nRRwRRn', '.nRrrn.', '..nnn..'],
    carrot: ['....ggG', '...gGg.', '..oOg..', '.oOOo..', '.oOo...', 'oo.....', 'o......'],
    worm: ['.....nn', '..nn.nN', '.nNNnN.', 'nN..n..', 'n......'],
    shell: ['..oOo..', '.oYOYo.', 'oYOYOYo', '.oYoyo.', '..oyo..', '..ooo..'],
    kelp: ['.g..Gg.', '.G..g..', '..g..G.', '.g..Gg.', '.G.gG..', '..gG...', '.gg....'],
    shrimp: ['...nn.n', '..oOoo.', '.oOO.o.', '.oOO...', '..oO...', '...oOO.', '....oo.'],
    drumstick: ['..noon.', '.noOoon', '.noOOon', '..noon.', '..Ww...', '.Ww....', '.wW....'],
    corn: ['...yy..', '..yYyy.', '..YyYy.', '.gYyYg.', '.GgYgG.', '..ggg..', '...g...'],
    berries: ['...gG..', '..g..g.', '.rr..rr', 'rRRrrRr', '.rrRRr.', '..rrr..'],
    critter: ['..k..k.', '..ggg..', '.gGGGg.', 'kggGggk', '.gGGGg.', 'k.ggg.k'],
    fish: ['...bbb.', 'b.bBBwb', 'bbBBBBb', 'b.bBBb.', '...bb..'],
    snow: ['b..b..b', '.b.b.b.', '..bbb..', 'bbbBbbb', '..bbb..', '.b.b.b.', 'b..b..b'],
    pine: ['...G...', '..gGg..', '.ggGgg.', '..gGg..', '.ggGgg.', 'gggGggg', '...n...'],
    palm: ['.gg.Gg.', 'g.GGg.G', '..GNgg.', '.g.N.Gg', '...N...', '..N....', '..N....'],
    spire: ['...B...', '..BbB..', '..BbBb.', '.BBbBb.', '.BbBBb.', '..bbb..'],
    town: ['...n...', '..oOo..', '.oOOOo.', '..WWW..', '..WbW..', '..WnW..'],
    sparkle: ['...Y...', '...y...', '..yYy..', 'YyyYyyY', '..yYy..', '...y...', '...Y...'],
    squiggle: ['..pppp.', '.pP..pP', '.p....p', '..pp...', '...Pp..', '.ppP...', 'pP.....'],
    fluff: ['..PPP..', '.PwwPP.', 'PwwwwwP', 'pwwwwww', '.PwwwwP', '..ppPP.'],
    world: ['..bbb..', '.bGGbb.', 'bGGbBBb', 'bBBbGgb', '.bBBGb.', '..bbb..'],
    m_poop: ['.....kk......', '....kNNk.....', '...kNNnNk....', '...kNnnNk....', '..kkNNNNkk...', '.kNNNnnNNNk..', '.kNwNNNnnNk..', 'kkNNNNNNNNkk.', 'kNNNnnnnNNNNk', 'kNwNNNNNnnNNk',
      'kNNNNNNNNNNNk', '.kkkkkkkkkkk.'],
    // Shop meals, in the same grain as the snacks
    sn_sandwich: ['......kk......', '.....kwwk.....', '....kwwwwk....', '...kwwwwwwk...', '..kwwwwwwwwk..', '.kGGGGGGGGGGk.', '.kRRRRRRRRRRk.', '.kYYYYYYYYYYk.', 'kwwwwwwwwwwwwk', 'kwwwwwwwwwwwwk',
      '.kkkkkkkkkkkk.'],
    sn_ramen: ['...W..W..W....', '....W..W..W...', '..............', 'kkkkkkkkkkkkkk', 'kYYYYwwYYYpYYk', 'kYyYYwyYYpwpYk', '.kYYYYYYYYpYk.', '.krrrrrrrrrrk.', '..krrrrrrrrk..', '...krrrrrrk...',
      '....kkkkkk....'],
    sn_spaghetti: ['.....rrrr.....', '....rRrrRr....', '...YYrrrrYY...', '..YyYYYYYYyY..', '..YYyYYyYYYY..', '.kkYYYYYYYYkk.', 'kWWWWWWWWWWWWk', '.kWWWWWWWWWWk.', '..kkkkkkkkkk..'],
    sn_curry: ['...wwww.......', '..wwwwwwnnnn..', '.wwwwwwnNNNNn.', '.wwwwwnNNoNNn.', '.wwwwwnNNNNgn.', '.kkwwwnnNNnkk.', 'kWWWWWWWWWWWWk', '.kWWWWWWWWWWk.', '..kkkkkkkkkk..'],
    sn_sushi: ['..rrrrr.......', '.rRRRRRr.oooo.', '.rrrrrrroOOOOo', '.kwwwwwkoooooo', '.kwwwwwkkwwwwk', '.kkkkkkkkwwwwk', '........kkkkkk'],
    sn_burger: ['...kkkkkkkk...', '..kOOwOOwOOk..', '.kOOOOOOOOOOk.', '.kOOOOOOOOOOk.', 'kGGGGGGGGGGGGk', 'knnnnnnnnnnnnk', 'kYYnnnnnnnYYnk', 'krrrrrrrrrrrrk', '.kOOOOOOOOOOk.', '.kOOOOOOOOOOk.',
      '..kkkkkkkkkk..'],
    // The scribble over an upset Tama. The care marks (rice ball, sun, tornado) are CARE_ART in meta.js.
    m_tangle: ['..nnnnnnn..', '.n.......n.', 'n..nnnnn..n', 'n.n.....n.n', 'n.n.nnn.n.n', 'n.n.n.n.n.n', 'n.n...n.n.n', 'n.nnnnn.n.n', 'n.......n..', '.nnnnnnn...'],
    // Mood marks at the screen's own grain: a note, a heart, a drop of sweat, a vein of anger, ? and !
    m_note: ['......kkkk..', '......kpPkk.', '......kpkpPk', '......kpkkpk', '......kpk.kk', '......kpk...', '......kpk...', '......kpk...', '..kkkkkpk...', '.kpPPpppk...',
      'kpPPppppk...', 'kpppppppk...', '.kppppkk....', '..kkkk......'],
    m_heart: ['.kkk...kkk.', 'krrrk.krrrk', 'krwRrkrrrrk', 'krRrrrrrrrk', 'krrrrrrrrrk', '.krrrrrrrk.', '..krrrrrk..', '...krrrk...', '....krk....', '.....k.....'],
    m_drop: ['...k...', '..kBk..', '..kBk..', '.kBBBk.', '.kBBBk.', 'kBwBBBk', 'kBwBBBk', 'kBBBBBk', 'kBBBBbk', '.kBBbk.', '..kkk..'],
    m_anger: ['..kkk.kkk..', '..krk.krk..', 'kkkrk.krkkk', 'krrrk.krrrk', 'kkkkk.kkkkk', '...........', 'kkkkk.kkkkk', 'krrrk.krrrk', 'kkkrk.krkkk', '..krk.krk..', '..kkk.kkk..'],
    m_q: ['.kkkkkk.', 'kyYYyyyk', 'kyykkyyk', 'kkk.kyyk', '...kyyk.', '..kyyk..', '..kyyk..', '..kkkk..', '..kkkk..', '..kyyk..', '..kyyk..', '..kkkk..'],
    m_excl: ['kkkk', 'kyYk', 'kyYk', 'kyyk', 'kyyk', 'kyyk', 'kyyk', 'kkkk', 'kkkk', 'kyyk', 'kyyk', 'kkkk'],
    // Snacks, each its own picture: fourteen squares across, so a list shows them at the screen's own grain.
    sn_peach: ['......gg......', '.....gGGg.....', '....kgGgk.....', '...kyyooyyk...', '..kyYYYoYYyk..', '.kyYwwYYoYYyk.', '.kyYwYYYoYYyk.', '.kyYYYYYoYYyk.',
      '.kyYYYYYYoYOk.', '.kyYYYYYYYOOk.', '..kyYYYYYOOk..', '...kyyYOOok...', '....kkkkkk....'],
    sn_donut: ['....kkkkkk....', '..kkPPPPPPkk..', '.kPPPrPPPPPPk.', '.kPPPPPPyPPPk.', 'kPPbPPkkPPPPPk', 'kPPPPk..kPPgPk', 'kPPPPk..kPPPPk', 'kPyPPPkkPPrPPk',
      '.kNPPPPPPPPNk.', '.kNNNPPPPNNNk.', '..kkNNNNNNkk..', '....kkkkkk....'],
    sn_pudding: ['......rr......', '.....kwwk.....', '....knnnnk....', '...knnnnnnk...', '...kYYYYYYk...', '..kYYYwYYYYk..', '..kYYYYYYYYk..', '.kYYYYYYYYYYk.',
      '.kYYYYYYYYYYk.', 'kWWWWWWWWWWWWk', '.kkWWWWWWWWkk.', '...kkkkkkkk...'],
    sn_cake: ['.......rr.....', '......rRRr....', '....kkrRRrkk..', '..kkwwwrrwwwk.', '.kwwwwwwwwwwk.', '.kOOOOOOOOOOk.', '.kwwwwwwwwwwk.', '.kPPrPPPrPPPk.',
      '.kwwwwwwwwwwk.', '.kOOOOOOOOOOk.', '.kOOOOOOOOOOk.', '..kkkkkkkkkk..'],
    sn_softserve: ['......kk......', '.....kwwk.....', '....kwwwwk....', '....kwWwwk....', '...kwwwwWwk...', '...kWwwwwwk...', '..kwwwWwwwwk..', '..kwwwwwwWwk..',
      '..kkOOOOOOkk..', '...kOnOnOOk...', '...kOOnOnOk...', '....kOnOOk....', '.....kOOk.....', '......kk......'],
    sn_love: ['....kkkkkk....', '...kPPPPPPk...', '..kPPrPPrPPk..', '..kPrrrrrrPk..', '..kPrrrrrrPk..', '..kPPrrrrPPk..', '..kPPPrrPPPk..', '..kkOOOOOOkk..',
      '...kOnOnOOk...', '...kOOnOnOk...', '....kOnOOk....', '.....kOOk.....', '......kk......'],
    sn_popcorn: ['...kk..kk.....', '..kYYkkYYkk...', '.kYYYYYYwYYk..', '.kYwYYYYYYYk..', '.kkYYYwYYYkk..', '.krwwrrwwrrk..', '.krwwrrwwrrk..', '.krwwrrwwrrk..',
      '..krwrrwwrk...', '..krwrrwwrk...', '..krwrrwwrk...', '...kwrrwwk....', '...kkkkkkk....'],
    sn_tea: ['....W....W....', '...W....W.....', '....W....W....', '..............', '.kkkkkkkkkk...', '.kGGGGGGGGkkk.', '.kwGGGGGGwk.wk', '.kwwwwwwwwk.wk',
      '.kwwwgwwwwkkk.', '.kwwgGgwwwk...', '..kwwgwwwk....', '...kkkkkk.....', '.kWWWWWWWWk...', '..kkkkkkkk....'],
    sn_cotton: ['....kkkkkk....', '..kkPPPPPPkk..', '.kPPPBBPPPPPk.', 'kPPBBBBBPPPPPk', 'kPBBwBBBBPPPPk', 'kPPBBBBBPPwPPk', 'kPPPBBBPPPPPPk', '.kPPPPPPPPPPk.',
      '..kkPPPPPPkk..', '....kkWWkk....', '......WW......', '......WW......', '......WW......', '......kk......'],
    sn_soda: ['.........rr...', '........rr....', '..kkkkkkrrkk..', '..kCCCCCrCCk..', '..kCwCCCrCCk..', '..kCCCCwCCCk..', '..kCCwCCCCCk..', '..kCCCCCCwCk..',
      '...kCCwCCCk...', '...kCCCCCCk...', '....kkkkkk....', '......kk......', '....kkkkkk....'],
    sn_random: ['....kkkkkk....', '..kkppppppkk..', '.kppPPPPPPppk.', '.kpPPwwwwPPpk.', 'kpPPwPPPPwPPpk', 'kpPPPPPPwwPPpk', 'kpPPPPPwwPPPpk', 'kpPPPPPwPPPPpk',
      'kpPPPPPPPPPPpk', 'kpPPPPPwPPPPpk', '.kppPPPPPPppk.', '..kkkkkkkkkk..'],
    sn_pancake: ['......kkk.....', '.....kYwYk....', '...kkkYYYkkk..', '..knnnnnnnnk..', '.kOnnOOOOnnOk.', '.kOOnOOOOOnOk.', '.kNNNNNNNNNNk.', '.kOOOOOOOOOOk.',
      '.kNNNNNNNNNNk.', '.kOOOOOOOOOOk.', '.kNNNNNNNNNNk.', 'kWWWWWWWWWWWWk', '.kkkkkkkkkkkk.'],
    sn_juice: ['....kkkkkk....', '....kwwwwk....', '.....kCCk.....', '....kCCCCk....', '...kCCCCCCk...', '...kCwCCCCk...', '...kCwCCCCk...', '...kCCCCCCk...',
      '...kWWWWWWk...', '...kWWWWWWk...', '...kCCCCCCk...', '...kCCCCCCk...', '....kkkkkk....'],
    sn_jelly: ['......kkk.....', '.....kcCck....', '....kcCCck....', '....kcCwck....', '....kcCCck....', '....kcCCck....', '....kcCCck....', '....kcCCck....',
      '....kWWWWk....', '....kWrWWk....', '....kWWWWk....', '.....kkkk.....'],
  }; // prettier-ignore
  const INK = {
    k: '#1c2a4a',
    w: '#ffffff',
    W: '#d9e4f2',
    r: '#e8456b',
    R: '#ff7d9a',
    y: '#f2b632',
    Y: '#ffe07a',
    p: '#ee6fb6',
    P: '#ffb1dc',
    b: '#3a8fe0',
    B: '#9dd2ff',
    c: '#39c6c0',
    C: '#a9f0ea',
    g: '#3dae5b',
    G: '#8fe08a',
    o: '#f08a38',
    O: '#ffc56b',
    n: '#8a5a2b',
    N: '#c98a3f',
    f: '#e8456b',
  };
  function stamp(c, name, x, y, sc = 1, remap) {
    stampRows(c, ICONS[name] || ICONS.dot, x, y, sc, remap);
  }
  // A care mark from meta.js (CARE_ART) on its 16 × 16 sprite; frame 1 of the sun is its twinkle.
  function careMark(c, key, frame = 0) {
    const art = typeof CARE_ART === 'undefined' ? null : CARE_ART[key];
    if (art) stampRows(c, frame && art.twinkle ? art.twinkle : art.rows, 0, 0, 1, art.ink);
  }
  function stampRows(c, rows, x, y, sc, remap) {
    rows.forEach((row, j) => {
      for (let i = 0; i < row.length; i++) {
        const ch = row[i];
        if (ch === '.') continue;
        c.fillStyle = (remap && remap[ch]) || INK[ch] || '#fff';
        c.fillRect(x + i * sc, y + j * sc, sc, sc);
      }
    });
  }
  // Fit an icon into a w x h cell, centred, at the largest whole-number size.
  function fitIcon(c, name, x, y, w, h, remap, pad = 1) {
    const rows = ICONS[name] || ICONS.dot;
    const iw = Math.max(...rows.map((r) => r.length)),
      ih = rows.length;
    const sc = Math.max(1, Math.floor(Math.min((w - pad * 2) / iw, (h - pad * 2) / ih)));
    stamp(c, name, x + Math.floor((w - iw * sc) / 2), y + Math.floor((h - ih * sc) / 2), sc, remap);
  }
  const disc = (c, cx, cy, rx, ry, col) => {
    c.fillStyle = col;
    for (let y = -ry; y <= ry; y++) {
      const half = Math.floor(rx * Math.sqrt(Math.max(0, 1 - (y * y) / (ry * ry || 1))));
      c.fillRect(Math.round(cx - half), Math.round(cy + y), half * 2 + 1, 1);
    }
  };
  function box(c, x, y, w, h, fill = '#ffffff', edge = '#1c2a6a', r = 4) {
    c.fillStyle = edge;
    c.fillRect(x + r, y, w - r * 2, h);
    c.fillRect(x, y + r, w, h - r * 2);
    c.fillRect(x + 1, y + 2, w - 2, h - 4);
    c.fillRect(x + 2, y + 1, w - 4, h - 2);
    c.fillStyle = fill;
    c.fillRect(x + r, y + 1, w - r * 2, h - 2);
    c.fillRect(x + 1, y + r, w - 2, h - r * 2);
    c.fillRect(x + 2, y + 2, w - 4, h - 4);
  }
  const seeded = (seed) => () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296;
  const FIELD_TONES = {
    land: ['#8fe36a', '#62c84f', '#c9f3ff', '#3f8f3c'],
    water: ['#7fdcf0', '#4fb8e6', '#d7f6ff', '#2c7fb0'],
    sky: ['#f6d7f3', '#cdb6f2', '#fff3d6', '#8f74c4'],
    forest: ['#7fe0b8', '#43b98c', '#d8fbe9', '#2a7a5e'],
    tropical: ['#ffe08a', '#59cf7c', '#aee9ff', '#e07a3a'],
    ice: ['#e9f7ff', '#bfe3f5', '#f7fdff', '#6aa6c9'],
    cosmic: ['#f08ad0', '#6a5fd0', '#2a2a6a', '#38d6c8'],
    newtama: ['#8fe36a', '#4fb8e6', '#c9f3ff', '#3f8f3c'],
    tama: ['#ffd37a', '#9fd65a', '#fff0c8', '#c9783a'],
  };
  // Painted scenery for guide graphics. Simple shapes of our own: hills, trees, waves, clouds, peaks.
  // One look per kind of field, in three framings: 'near' and 'far' fill the 128 x 128 screen, 'map' is the 512 x 512 field.
  const SCENES = {
    land: { sky: ['#8fd4ff', '#bfeaff', '#eafaff'], ground: ['#96e672', '#84da62'], far: '#62c84f', ink: '#3f8f3c', deco: 'trees' },
    water: { sky: ['#2a86cc', '#46a8e2', '#7fd0f0'], ground: ['#f4e6b0', '#e8d698'], far: '#2c7fb0', ink: '#c9ac6a', deco: 'sea' },
    sky: { sky: ['#ffcfe6', '#f3d2f5', '#ddd2fb'], ground: ['#ffffff', '#f1eaff'], far: '#e6d8ff', ink: '#c3aef2', deco: 'clouds' },
    forest: { sky: ['#aee8d2', '#d2f8e6', '#effff6'], ground: ['#74d4a4', '#5fc592'], far: '#3fa97c', ink: '#2a7a5e', deco: 'pines' },
    tropical: { sky: ['#6fd0ff', '#a6e6ff', '#e0f8ff'], ground: ['#ffeab0', '#f8dc92'], far: '#39b8e0', ink: '#dba24e', deco: 'palms' },
    ice: { sky: ['#b4dcf2', '#dbf0fd', '#f7fdff'], ground: ['#f6fcff', '#e4f3fb'], far: '#a8d4ec', ink: '#8fc0dc', deco: 'peaks' },
    cosmic: { sky: ['#17174e', '#27276a', '#46388a'], ground: ['#6c61d2', '#5c51c2'], far: '#8a6fe0', ink: '#38d6c8', deco: 'craters' },
    newtama: { sky: ['#8fd4ff', '#bfeaff', '#eafaff'], ground: ['#a2e28c', '#8fd67c'], far: '#58bfe8', ink: '#3f8f3c', deco: 'town' },
    tama: { sky: ['#ffe2a8', '#ffeec6', '#fff8e4'], ground: ['#bce474', '#aad664'], far: '#9fd65a', ink: '#b9783a', deco: 'town' },
  };
  // Blend two '#rrggbb' colours; the answer is '#rrggbb' too, so blends can be blended again.
  const mix = (a, b, t) => {
    const pa = parseInt(a.slice(1), 16),
      pb = parseInt(b.slice(1), 16),
      ch = (sh) => Math.round(((pa >> sh) & 255) * (1 - t) + ((pb >> sh) & 255) * t);
    return '#' + ((1 << 24) | (ch(16) << 16) | (ch(8) << 8) | ch(0)).toString(16).slice(1);
  };
  function bands(c, w, y0, y1, cols, steps = 9) {
    for (let i = 0; i < steps; i++) {
      const k = (i / (steps - 1)) * (cols.length - 1),
        j = Math.min(cols.length - 2, Math.floor(k));
      c.fillStyle = mix(cols[j], cols[j + 1], k - j);
      const ya = Math.round(y0 + ((y1 - y0) * i) / steps);
      c.fillRect(0, ya, w, Math.round(y0 + ((y1 - y0) * (i + 1)) / steps) - ya);
    }
  }
  const tri = (c, x, baseY, halfW, height, col) => {
    c.fillStyle = col;
    for (let i = 0; i < height; i++) {
      const hw = Math.round((halfW * (i + 1)) / height);
      c.fillRect(x - hw, baseY - height + i, hw * 2 + 1, 1);
    }
  };
  const puff = (c, x, y, r, col = '#ffffff') => {
    disc(c, x, y, r, Math.round(r * 0.6), col);
    disc(c, x - r * 0.65, y + 1, r * 0.6, r * 0.42, col);
    disc(c, x + r * 0.7, y + 1, r * 0.55, r * 0.4, col);
  };
  const PIECES = {
    tree(c, x, y, P) {
      c.fillStyle = '#8a5a2b';
      c.fillRect(x - 1, y - 9, 3, 9);
      disc(c, x, y - 15, 8, 7, P.ink);
      disc(c, x - 1, y - 16, 7, 6, P.far);
      disc(c, x - 3, y - 18, 2, 1, 'rgba(255,255,255,.4)');
    },
    pine(c, x, y, P, k = 1) {
      c.fillStyle = '#7a4a2b';
      c.fillRect(x - 1, y - 4, 3, 4);
      tri(c, x, y - 2, Math.round(7 * k), Math.round(9 * k), P.ink);
      tri(c, x, y - 2 - Math.round(6 * k), Math.round(5 * k), Math.round(8 * k), P.far);
      tri(c, x, y - 2 - Math.round(12 * k), Math.round(3 * k), Math.round(6 * k), P.far);
    },
    palm(c, x, y, P, lean = 1) {
      c.fillStyle = '#b07a3a';
      for (let i = 0; i < 20; i++) c.fillRect(x + Math.round((lean * i * i) / 70), y - i, 2, 1);
      const tx = x + Math.round((lean * 400) / 70),
        ty = y - 20;
      for (const [dx, dy, col] of [[-1, 0.1, '#2fa85a'], [1, 0.1, '#2fa85a'], [-0.8, -0.5, '#46c06a'], [0.8, -0.5, '#46c06a'], [0, -0.9, '#58cf7c']]) // prettier-ignore
        for (let i = 1; i < 10; i++) {
          c.fillStyle = col;
          c.fillRect(Math.round(tx + dx * i), Math.round(ty + dy * i + (i * i) / 13), 2, 2);
        }
      c.fillStyle = '#8a5a2b';
      c.fillRect(tx, ty + 1, 2, 2);
    },
    peak(c, x, y, P, k = 1) {
      const hw = Math.round(17 * k),
        ht = Math.round(24 * k);
      tri(c, x, y, hw, ht, P.far);
      tri(c, x + 3, y, Math.round(hw * 0.6), Math.round(ht * 0.72), P.ink);
      tri(c, x, y - ht + Math.round(ht * 0.34), Math.round(hw * 0.34), Math.round(ht * 0.34), '#ffffff');
    },
    house(c, x, y, P, k = 0) {
      c.fillStyle = ['#fff3d6', '#ffe0ec', '#e3f1ff'][k % 3];
      c.fillRect(x - 5, y - 7, 11, 7);
      tri(c, x, y - 7, 7, 5, ['#e8705f', '#6f7bd6', '#f2a03a'][k % 3]);
      c.fillStyle = '#6a4a2b';
      c.fillRect(x - 1, y - 4, 3, 4);
      c.fillStyle = '#7fc4f0';
      c.fillRect(x + 2, y - 5, 2, 2);
    },
    weed(c, x, y, P, k = 1) {
      for (let i = 0; i < 16 * k; i++) {
        c.fillStyle = i % 5 ? '#2fa870' : '#58cf9a';
        c.fillRect(x + Math.round(Math.sin(i / 2.2) * 2), y - i, 2, 1);
      }
    },
    crater(c, x, y, P, r = 7) {
      disc(c, x, y, r + 1, Math.round(r * 0.45) + 1, '#8f84ea');
      disc(c, x, y + 1, r, Math.round(r * 0.4), '#4a40a8');
    },
  };
  // A distant landmark anchors each habitat. The wide map repeats it at long intervals so the
  // camera can find it again. Its close-up sits beside the Tama, clear of menus and game pieces.
  const landmarkX = (fid, w) => ['water', 'forest', 'ice', 'newtama'].includes(fid) ? w - 23 : 23;
  function millWheel(c, x, y, angle, dusk, night) {
    const rim = night ? '#566279' : dusk ? '#a68462' : '#937d63',
      face = night ? '#788398' : dusk ? '#d0ae82' : '#dccdaf',
      spokes = night ? '#a4acb7' : '#f6e8c9';
    disc(c, x, y, 6, 6, rim);
    disc(c, x, y, 5, 5, face);
    c.fillStyle = spokes;
    for (let blade = 0; blade < 4; blade++) {
      const a = angle + blade * Math.PI / 2;
      for (let r = 1; r < 6; r++) c.fillRect(x + Math.round(Math.cos(a) * r), y + Math.round(Math.sin(a) * r), 1, 1);
    }
    c.fillStyle = rim;
    c.fillRect(x - 1, y - 1, 2, 2);
  }
  function landmark(c, fid, x, y, night) {
    const rect = (dx, dy, w, h, col) => {
      c.fillStyle = col;
      c.fillRect(x + dx, y + dy, w, h);
    };
    const lamp = night ? '#fff1ad' : '#badbe3';
    switch (fid) {
      case 'land': // timber mill above the meadow
        rect(-7, -11, 14, 11, '#e4d7b8');
        rect(3, -11, 4, 11, '#c3ac88');
        tri(c, x, y - 11, 9, 7, '#a76e68');
        rect(-5, -2, 10, 2, '#ad9270');
        rect(4, -7, 2, 3, lamp);
        millWheel(c, x - 2, y - 8, 0, false, false);
        break;
      case 'water': // branching reef around an open arch
        for (let dx = -14; dx <= 14; dx++) {
          const top = Math.round(-Math.sqrt(196 - dx * dx)),
            bottom = Math.abs(dx) < 8 ? -Math.round(Math.sqrt(64 - dx * dx)) : 0;
          rect(dx, top, 1, bottom - top + 1, dx < 3 ? '#d0839b' : '#ad7492');
          if (dx % 3 !== 0) rect(dx, top, 1, 2, '#f7b6af');
        }
        for (const dx of [-11, -6, 8, 12]) {
          const base = Math.round(-Math.sqrt(196 - dx * dx));
          rect(dx, base - 6, 2, 7, '#eea598');
          rect(dx - 2, base - 4, 2, 2, '#e59496');
          rect(dx - 2, base - 6, 1, 3, '#f7c4ae');
        }
        break;
      case 'sky': // a hanging island with a thin ribbon of falling mist
        tri(c, x, y - 16, 12, 4, '#c5b3dd');
        for (let dy = 0; dy < 9; dy++) rect(-10 + dy, -16 + dy, 21 - dy * 2, 1, dy < 4 ? '#baa8cd' : '#a397c0');
        puff(c, x - 3, y - 19, 9, '#f6eefa');
        rect(3, -17, 3, 14, '#dfedfb');
        rect(3, -16, 1, 13, '#f9f9ff');
        break;
      case 'forest': // mossy spring with stepped stones and a pool
        disc(c, x, y - 1, 14, 3, '#6bb5a6');
        disc(c, x + 1, y - 2, 11, 2, '#a1ddd0');
        rect(-10, -12, 10, 10, '#668f82');
        rect(-12, -13, 13, 3, '#7da789');
        rect(-10, -15, 9, 2, '#9fbd89');
        rect(-3, -11, 4, 10, '#a7ddd0');
        rect(-2, -11, 1, 9, '#def0d8');
        rect(3, -5, 7, 3, '#79a58f');
        rect(4, -6, 4, 1, '#a4bc90');
        break;
      case 'tropical': // a crescent of shallow water and a sail beyond the beach
        disc(c, x, y - 2, 17, 4, '#b5dcd2');
        disc(c, x, y - 3, 14, 2, '#7ccad1');
        rect(0, -17, 1, 14, '#7e968d');
        for (let i = 1; i <= 9; i++) rect(-i, -15 + i, i, 1, '#fff1c0');
        for (let i = 1; i <= 5; i++) rect(1, -11 + i, i, 1, '#eda78d');
        rect(-6, -5, 13, 2, '#9d8f7f');
        rect(-4, -3, 9, 1, '#c5a082');
        break;
      case 'ice': // a blue opening beneath a wind-cut shelf of ice
        for (let dx = -16; dx <= 16; dx++) {
          const top = -16 + Math.floor(Math.abs(dx + 3) / 5),
            bottom = Math.abs(dx) < 9 ? -11 + Math.floor(Math.abs(dx) / 2) : 0;
          rect(dx, top, 1, bottom - top + 1, dx > 0 ? '#7eb6d4' : '#92c9de');
          rect(dx, top, 1, dx < 3 ? 4 : 2, '#e2f4fa');
        }
        for (const dx of [-7, -3, 4, 7]) rect(dx, -8, 1, dx % 2 ? 4 : 2, '#b8dfed');
        rect(10, -8, 2, 3, '#acd7e7');
        break;
      case 'cosmic': // a listening dish on the violet ridge
        rect(-2, -8, 4, 8, '#9183c0');
        rect(-6, -2, 12, 2, '#a7a2cf');
        for (let dx = -10; dx <= 10; dx++) {
          const rim = -13 + Math.round(dx * 0.32);
          const thick = Math.round((1 - dx * dx / 100) * 5);
          rect(dx, rim, 1, 1 + thick, '#aaa3d8');
          rect(dx, rim, 1, 1, '#b6f2e5');
        }
        for (let i = 0; i < 5; i++) rect(1 + Math.floor(i / 2), -14 - i, 1, 1, '#c4b1de');
        rect(2, -19, 3, 2, '#f7c7dc');
        break;
      case 'newtama': // stone footbridge over a canal
        disc(c, x, y - 1, 17, 3, '#8acacb');
        for (let dx = -16; dx <= 16; dx++) {
          const rise = Math.round(6 * Math.cos(dx * Math.PI / 32));
          rect(dx, -rise - 3, 1, 4, '#b59b89');
          rect(dx, -rise - 4, 1, 2, '#e0cba8');
        }
        for (let dx = -14; dx <= 14; dx += 7) {
          const rise = Math.round(6 * Math.cos(dx * Math.PI / 32));
          rect(dx, -rise - 7, 1, 4, '#af947d');
        }
        break;
      case 'tama': // a tile-roofed bell tower above the old town
        rect(-6, -17, 12, 17, '#edc397');
        rect(3, -17, 3, 17, '#c49b77');
        tri(c, x, y - 17, 8, 6, '#bc7e78');
        rect(-6, -16, 12, 1, '#d9a07b');
        rect(-3, -13, 6, 6, '#977c76');
        disc(c, x, y - 10, 2, 2, '#e2bc7d');
        rect(-1, -5, 3, 5, lamp);
        break;
    }
  }
  // Field-edge vignettes, drawn on the native pixel grid. Each has a different silhouette even
  // at thumbnail size. These are part of the guide's landscape, separate from toys and food.
  const fieldEdges = {
    land: { // Split-rail fence with flowering clover.
      colors: { a: '#735c40', b: '#a78557', c: '#d5ba80', d: '#427f50', e: '#fff3c0' },
      rows: ['..cb..........cb', '..ba..........ba', '..ba...cccbbb.ba', '.ccccbbbbbbaacba', '..baa.........ba',
        '..ba..cccbbb..ba', '.cccbbaabbbaacba', '..baa......e..ba', '.dba..d...ded.ba', 'ddba.ddd..ddd.ba'],
    },
    water: { // A sea fan, with open forks between its branches.
      colors: { a: '#a86176', b: '#cc7b86', c: '#efa397', d: '#ffd5b0', e: '#a79a88' },
      rows: ['.....d...d.....', '.d...c..dc..d..', '.c.d.cc.c...c.d', 'dcc.c.cbc..dc.c', '.bc.c..bc..c.cc',
        '..bcbb.bcb.cbba', '...b.bbbbbcba..', '....ba.bbbb....', '.....ba.bba....', '......bbba.....', '.......ba......', '.....eeaaee....'],
    },
    sky: { // A small striped windsock anchored at the cloud bank.
      colors: { a: '#7e749f', b: '#ae9bc2', c: '#d48aa6', d: '#fae5dc', e: '#dde1f3' },
      rows: ['..b............', '..a.dddcc......', '..adddccddcc...', '..abddccddccdd.', '..a.bbccdcccd..',
        '..a......bcc.d.', '..a............', '..a............', '..a............', '.eabee.........'],
    },
    forest: { // Shelf mushrooms growing out of a mossy fallen log.
      colors: { a: '#645242', b: '#967855', c: '#b97a63', d: '#f4d5a2', e: '#81ab70' },
      rows: ['..........dd....','....dd...dccc...', '...dcccd..bb....','.....b...ddcc...', '...eebeee.beee..',
        '.eeeeeebbbaabbe.', 'bbaabbabbbaaabba', 'bddbaabbbbabbbba', 'bdbdbbaaaaaabbba', '.bbbaaa...aa....'],
    },
    tropical: { // Broad beach leaves and a small hibiscus.
      colors: { a: '#44765a', b: '#489963', c: '#86c275', d: '#f18b7a', e: '#ffe4a3' },
      rows: ['......c..cc....','.....cc.ccb..c.', '.....cbccb..cc.', '.ccc.cbcb..ccb.', '..ccbccb..cbb..',
        '...ccbcbbbbb.dd', 'ccc..bbabbb.ded', '.ccbbbabab...d.', '....bbbaba..b..', '......aabaa....'],
    },
    ice: { // Splintered ice with distinct lit and shaded facets.
      colors: { a: '#6b9fbe', b: '#8ebbd5', c: '#b8e2ec', d: '#f7ffff', e: '#d9edf7' },
      rows: ['.......d.......', '......dca......', '.....dccba.....', '..d..dccba.....', '.dcb.dccba..dc.',
        '.dccbdccba.dcb.', '..ccbbccba.dcba', '..dcbbccbadccba', '...ccbccbacccb.', '...bccbbbccba..', '.eeebbabbbaee..'],
    },
    cosmic: { // Three hollow mineral chimneys.
      colors: { a: '#674486', b: '#9c72c4', c: '#6dcac3', d: '#b0f0dc', e: '#dca1d0' },
      rows: ['.........ddd...', '........dbaac..', '........dcbbc..', '........bcbbb..', '...ee...bcbbb..',
        '..eaaeb.bcbb...','..ebbe..bcbb.d.', '..bbbb..bcbbdac','...bbbbcbbb.bcb', '...bbbccbbbbbcb', '..bbbaaaabbbba.'],
    },
    newtama: { // Rushes between stone blocks on the canal bank.
      colors: { a: '#56837f', b: '#95b8af', c: '#ccd6c3', d: '#7b995a', e: '#ab8059' },
      rows: ['....e..........', '..e.e...e......','..e.d..ee......', '..d.d..d.......', '.dddd.dd..ccc..',
        '..ddddd..cbbba.', '..ddd..cccbbbaa', '.ccccc.cbbbaa..', 'cbbbbbaccaaaaa.', '.aaaaaa........'],
    },
    tama: { // A small citrus espalier against the old town wall.
      colors: { a: '#8d765a', b: '#aac087', c: '#61935c', d: '#efaa57', e: '#f7d58a' },
      rows: ['..a........a..', '..a..bb..cca..', '..abbbcccbba..', '..aacedcccca..', '..bbcdcbbaaa..',
        '..accbcca.ba..', '..a.bbccccba..', '..abcbccedca..', '..aaccbccdaa..', '..a..cc....a..'],
    },
  };
  function fieldEdge(c, fid, x, y) {
    const { colors, rows } = fieldEdges[fid] || fieldEdges.land;
    const left = x - Math.floor(rows[0].length / 2);
    disc(c, x + 1, y, Math.floor(rows[0].length / 2), 2, 'rgba(34,51,62,.12)');
    stampRows(c, rows, left, y - rows.length + 1, 1, colors);
  }
  // A painted scene by moonlight: every colour moves onto a ramp from deep blue through teal to pale lilac, by how
  // light it was, and keeps a little of its own hue. A cloudy night is the same, darker.
  function moonlight(c, w, h, dark) {
    const im = c.getImageData(0, 0, w, h),
      d = im.data,
      ramp = dark ? [[16, 24, 60], [46, 72, 114], [118, 138, 182]] : [[22, 36, 88], [58, 108, 148], [172, 190, 232]];
    for (let i = 0; i < d.length; i += 4) {
      const l = (d[i] * 0.3 + d[i + 1] * 0.59 + d[i + 2] * 0.11) / 255,
        a = ramp[l < 0.5 ? 0 : 1],
        b = ramp[l < 0.5 ? 1 : 2],
        k = l < 0.5 ? l * 2 : l * 2 - 1;
      for (let j = 0; j < 3; j++) d[i + j] = Math.round((a[j] + (b[j] - a[j]) * k) * 0.8 + d[i + j] * 0.2);
    }
    c.putImageData(im, 0, 0);
  }
  function paintScene(c, w, h, fid, variant, kind) {
    const P = SCENES[fid] || SCENES.land,
      map = kind === 'map',
      rnd = seeded(fid.length * 97 + fid.charCodeAt(0) * 7 + w + (kind === 'near' ? 5 : 0));
    const hz = Math.floor(h * (map ? 0.42 : kind === 'far' ? 0.37 : 0.47));
    // Morning is an extra guide-only variant; device sprite indices remain unchanged.
    const morning = map ? variant === 7 : variant >= 6,
      tod = morning ? 0 : map ? (variant === 4 ? 1 : variant >= 5 ? 2 : 0) : variant >= 4 ? 2 : variant >= 2 ? 1 : 0,
      dull = map && (variant === 1 || variant === 3 || variant === 6);
    const under = P.deco === 'sea',
      space = P.deco === 'craters';
    const every = (gap, fn, x0 = 0) => {
      for (let x = x0 + rnd() * gap * 0.5; x < w; x += gap * (0.75 + rnd() * 0.5)) fn(Math.round(x));
    };
    /* sky */
    const skyColours = morning && !under && !space ? [mix(P.sky[0], '#c8b7e7', 0.48), '#f8d8d0', '#ffedca']
      : tod === 2 && !under && !space ? ['#4f578c', '#7776a7', '#b09db9']
      : tod === 1 && !under && !space ? [mix(P.sky[0], '#b19bc6', 0.6), '#f5c1b0', '#ffdfae'] : P.sky;
    bands(c, w, 0, hz + 2, skyColours);
    if (space) {
      for (let i = 0; i < (w * hz) / 190; i++) {
        c.fillStyle = ['#ffffff', '#ffe07a', '#9dd2ff', '#ff9ad0'][Math.floor(rnd() * 4)];
        c.fillRect(Math.floor(rnd() * w), Math.floor(rnd() * hz), 1, 1);
      }
      every(260, (x) => {
        const y = Math.round(hz * 0.3);
        disc(c, x + 30, y, 9, 9, '#ffb86a');
        disc(c, x + 28, y - 2, 6, 5, '#ffd9a0');
        c.fillStyle = '#ffe9c8';
        c.fillRect(x + 15, y + 1, 31, 1);
        c.fillRect(x + 17, y + 2, 27, 1);
      });
    } else if (under) {
      // light falling through the water, and bubbles
      c.fillStyle = 'rgba(255,255,255,.10)';
      every(46, (x) => {
        for (let y = 0; y < hz; y++) c.fillRect(x + Math.round(y * 0.45), y, 7 + (y >> 4), 1);
      });
      for (let i = 0; i < (w * hz) / 520; i++) stamp(c, 'bubble', Math.floor(rnd() * (w - 6)), Math.floor(rnd() * (hz - 8)), 1);
    } else {
      if (tod === 1) disc(c, Math.round(w * (map ? 0.2 : 0.72)), hz - 2, 13, 13, '#ffe07a');
      else if (tod === 0 && (P.deco === 'palms' || P.deco === 'town')) {
        every(300, (x) => {
          disc(c, x + 96, Math.round(hz * 0.24), 9, 9, '#fff3a8');
          disc(c, x + 96, Math.round(hz * 0.24), 7, 7, '#ffe14a');
        });
      }
      every(P.deco === 'clouds' ? 34 : 58, (x) =>
        puff(c, x, Math.round(hz * (0.14 + rnd() * 0.34)), 7 + Math.floor(rnd() * 5), P.deco === 'clouds' ? '#fff6fb' : 'rgba(255,255,255,.9)'),
      );
      if (tod === 0 && P.deco === 'clouds')
        every(330, (x) => {
          // a rainbow rising out of the clouds
          ['#ff8fa6', '#ffc56b', '#ffe97a', '#8fe08a', '#8fc8ff', '#c3a4f6'].forEach((col, i) => {
            c.strokeStyle = col;
            c.lineWidth = 2;
            c.beginPath();
            c.arc(x + 60, hz + 4, 40 - i * 2, Math.PI, Math.PI * 2);
            c.stroke();
          });
        });
      if (P.deco === 'peaks') for (let i = 0; i < (w * hz) / 420; i++) c.fillRect(Math.floor(rnd() * w), Math.floor(rnd() * hz), 1, 1, (c.fillStyle = '#ffffff'));
    }
    // A low-contrast silhouette behind the treeline keeps the sky, far hills and
    // walkable foreground distinct even when the camera only shows a slice of the map.
    if (!space && P.deco !== 'clouds') {
      for (let layer = 0; layer < 2; layer++) {
        c.fillStyle = mix(skyColours[2], P.far, 0.22 + layer * 0.13);
        for (let x = 0; x < w; x++) {
          const rise = Math.sin(x / 26 + fid.length + layer) * 6 + Math.cos(x / 17 - layer) * 3;
          const top = hz - 21 + layer * 8 + Math.round(rise);
          c.fillRect(x, top, 1, hz - top + 1);
        }
      }
    }
    /* what stands on the horizon */
    if (P.deco === 'trees' || P.deco === 'town') {
      every(84, (x) => disc(c, x, hz + 12, 52, 26, P.far));
      every(120, (x) => disc(c, x + 40, hz + 14, 40, 20, mix(P.far, '#ffffff', 0.22)));
      if (P.deco === 'town') {
        let k = 0;
        every(52, (x) => PIECES.house(c, x, hz + 1 - Math.floor(rnd() * 4), P, k++));
      }
      every(P.deco === 'town' ? 70 : 38, (x) => PIECES.tree(c, x, hz + 2 + Math.floor(rnd() * 3), P));
    } else if (P.deco === 'pines') {
      every(13, (x) => PIECES.pine(c, x, hz + 1, { ink: '#2f8f6a', far: '#3a9c76' }, 1.15));
      every(24, (x) => PIECES.pine(c, x, hz + 3 + Math.floor(rnd() * 3), P, 0.8 + rnd() * 0.5));
    } else if (P.deco === 'palms') {
      c.fillStyle = P.far;
      c.fillRect(0, hz - 12, w, 14);
      c.fillStyle = '#7fd8f2';
      c.fillRect(0, hz - 12, w, 2);
      c.fillStyle = '#ffffff';
      for (let i = 0; i < w / 9; i++) c.fillRect(Math.floor(rnd() * w), hz - 9 + Math.floor(rnd() * 9), 4 + Math.floor(rnd() * 5), 1);
      c.fillRect(0, hz + 1, w, 1);
      every(70, (x) => PIECES.palm(c, x, hz + 6 + Math.floor(rnd() * 5), P, rnd() < 0.5 ? 1 : -1));
    } else if (P.deco === 'peaks') {
      every(30, (x) => PIECES.peak(c, x, hz + 2, { far: '#c4e2f4', ink: '#b0d4ea' }, 0.8 + rnd() * 0.5));
      every(44, (x) => PIECES.peak(c, x, hz + 2, P, 0.7 + rnd() * 0.7));
    } else if (P.deco === 'clouds') {
      every(22, (x) => puff(c, x, hz - 2 + Math.floor(rnd() * 4), 11 + Math.floor(rnd() * 6), P.far));
      every(26, (x) => puff(c, x, hz + 3, 10 + Math.floor(rnd() * 5), '#ffffff'));
    } else if (under) {
      every(64, (x) => disc(c, x, hz + 8, 30 + rnd() * 14, 15 + rnd() * 6, P.far));
      every(52, (x) => disc(c, x + 20, hz + 6, 16 + rnd() * 8, 9 + rnd() * 4, '#e86fa0'));
      every(40, (x) => disc(c, x + 8, hz + 5, 9 + rnd() * 5, 7 + rnd() * 3, '#ff9a7a'));
      every(30, (x) => PIECES.weed(c, x, hz + 4, P, 0.8 + rnd() * 0.7));
    } else if (space) {
      every(74, (x) => disc(c, x, hz + 12, 46, 20, P.far));
      every(96, (x) => disc(c, x + 30, hz + 10, 30, 13, '#a68cf0'));
    }
    /* the ground, a little deeper in tone towards the front */
    bands(c, w, hz + (P.deco === 'clouds' ? 6 : 2), h, [P.ground[0], P.ground[1], mix(P.ground[1], P.ink, 0.12)], 5);
    // The shallow shoreline, snow shelf and cloud bank have a stepped, irregular lip.
    // These lines follow the landscape and stay visible without any animation.
    if (under || P.deco === 'palms' || P.deco === 'clouds' || P.deco === 'peaks') {
      const bank = under ? ['#d8d6a9', '#f9edc3'] : P.deco === 'palms' ? ['#a4e1dc', '#fff4d4']
        : P.deco === 'clouds' ? ['#e2d9f4', '#f8f1fc'] : ['#b8dbe7', '#edf8fb'];
      for (let x = 0; x < w; x++) {
        const y = hz + 2 + Math.round((1 + Math.sin(x / 17)) * 1.5 + (1 + Math.cos(x / 6)) * 0.8);
        c.fillStyle = bank[0];
        c.fillRect(x, y, 1, 2);
        c.fillStyle = bank[1];
        c.fillRect(x, y - 1, 1, 1);
      }
    }
    const area = (w * (h - hz)) / 1000;
    const spot = () => [Math.floor(rnd() * (w - 8)) + 4, hz + 8 + Math.floor(rnd() * Math.max(1, h - hz - 12))];
    if (P.deco === 'trees' || P.deco === 'pines' || P.deco === 'town') {
      for (let i = 0; i < area * 2.6; i++) {
        const [x, y] = spot();
        c.fillStyle = rnd() < 0.5 ? P.far : P.ink;
        c.fillRect(x, y, 3, 1);
        c.fillRect(x + 1, y - 1, 1, 1);
      }
      for (let i = 0; i < area * 0.55; i++) {
        const [x, y] = spot();
        if (P.deco === 'pines' && i % 2) {
          // a small mushroom
          c.fillStyle = '#fff6e4';
          c.fillRect(x, y, 2, 2);
          c.fillStyle = '#e8456b';
          c.fillRect(x - 1, y - 2, 4, 2);
          c.fillStyle = '#ffffff';
          c.fillRect(x, y - 2, 1, 1);
          continue;
        }
        c.fillStyle = ['#ffffff', '#ffe07a', '#ffb1dc'][i % 3];
        c.fillRect(x - 1, y, 3, 1);
        c.fillRect(x, y - 1, 1, 3);
        c.fillStyle = '#f08a38';
        c.fillRect(x, y, 1, 1);
      }
    } else if (under || P.deco === 'palms') {
      for (let i = 0; i < area * 2.2; i++) {
        const [x, y] = spot();
        c.fillStyle = rnd() < 0.6 ? mix(P.ground[0], '#ffffff', 0.5) : P.ink;
        c.fillRect(x, y, 2 + Math.floor(rnd() * 4), 1);
      }
      for (let i = 0; i < area * 0.45; i++) {
        const [x, y] = spot();
        if (i % 3 === 0) stamp(c, 'star', x - 3, y - 3, 1, { y: '#ff8f6a', Y: '#ffc0a0' });
        else {
          c.fillStyle = i % 3 === 1 ? '#ffffff' : '#ffc4dc';
          c.fillRect(x - 1, y, 3, 2);
          c.fillRect(x, y - 1, 1, 1);
        }
      }
      if (under) every(58, (x) => {
        const y = hz + 22 + Math.floor(rnd() * (h - hz - 30));
        if (!map || y < h * 0.48 || y > h * 0.68) PIECES.weed(c, x, y, P, 0.6);
      });
    } else if (P.deco === 'clouds') {
      for (let i = 0; i < area * 1.5; i++) {
        const [x, y] = spot();
        c.strokeStyle = rnd() < 0.5 ? P.far : P.ink;
        c.lineWidth = 1;
        c.beginPath();
        c.arc(x, y + 3, 5 + rnd() * 5, Math.PI * 1.15, Math.PI * 1.85);
        c.stroke();
      }
      for (let i = 0; i < area * 0.4; i++) {
        const [x, y] = spot();
        stamp(c, 'star', x - 3, y - 3, 1, { y: '#ffd24a', Y: '#fff0a0' });
      }
    } else if (P.deco === 'peaks') {
      for (let i = 0; i < area * 1.8; i++) {
        const [x, y] = spot();
        c.fillStyle = rnd() < 0.6 ? P.far : '#ffffff';
        c.fillRect(x, y, 3 + Math.floor(rnd() * 5), 1);
      }
      for (let i = 0; i < area * 0.5; i++) {
        const [x, y] = spot();
        c.fillStyle = '#9fd8f6';
        c.fillRect(x - 1, y, 3, 1);
        c.fillRect(x, y - 1, 1, 3);
      }
    } else if (space) {
      for (let i = 0; i < area * 0.5; i++) {
        const [x, y] = spot();
        PIECES.crater(c, x, y, P, 4 + Math.floor(rnd() * 6));
      }
      for (let i = 0; i < area * 1.6; i++) {
        const [x, y] = spot();
        c.fillStyle = rnd() < 0.5 ? P.ink : '#ff9ad0';
        c.fillRect(x, y, 1, 1);
      }
    }
    // Larger things on the ground: bushes and rocks, coral, stumps, snow mounds, crystals.
    const thing = (x, y, i) => {
      const d = P.deco;
      if (d === 'trees' || d === 'town') {
        if (i % 3 === 2) {
          disc(c, x, y, 5, 3, '#9aa3ad');
          disc(c, x - 1, y - 1, 4, 2, '#c8ced6');
        } else {
          disc(c, x, y, 7, 4, P.ink);
          disc(c, x - 1, y - 2, 6, 4, P.far);
          disc(c, x - 3, y - 4, 2, 1, 'rgba(255,255,255,.4)');
          if (i % 3) {
            c.fillStyle = ['#ffffff', '#ffb1dc', '#ffe07a'][i % 3];
            c.fillRect(x - 3, y - 3, 1, 1);
            c.fillRect(x + 2, y - 2, 1, 1);
            c.fillRect(x, y - 5, 1, 1);
          }
        }
      } else if (d === 'pines') {
        if (i % 2) {
          c.fillStyle = '#7a4a2b';
          c.fillRect(x - 3, y - 3, 7, 4);
          disc(c, x, y - 3, 3, 1, '#d9b98a');
        } else {
          tri(c, x - 3, y, 3, 5, P.ink);
          tri(c, x + 2, y, 3, 6, '#3fa97c');
          tri(c, x, y, 2, 7, P.ink);
        }
      } else if (d === 'sea') {
        if (i % 2) {
          disc(c, x, y, 6, 4, '#e86fa0');
          disc(c, x - 1, y - 1, 4, 2, '#ff9ac0');
          c.fillStyle = '#ffd0e4';
          c.fillRect(x - 3, y - 2, 1, 1);
          c.fillRect(x + 1, y - 3, 1, 1);
        } else {
          disc(c, x, y, 5, 3, '#8a9ab8');
          disc(c, x - 1, y - 1, 4, 2, '#b4c2d8');
        }
      } else if (d === 'palms') {
        if (i % 2) {
          disc(c, x, y, 5, 3, '#c9b89a');
          disc(c, x - 1, y - 1, 4, 2, '#e6dac4');
        } else {
          disc(c, x, y, 5, 3, '#2fa85a');
          tri(c, x - 2, y - 2, 2, 5, '#46c06a');
          tri(c, x + 3, y - 2, 2, 4, '#58cf7c');
        }
      } else if (d === 'clouds') {
        puff(c, x, y, 8, P.far);
        puff(c, x - 1, y - 2, 7, '#ffffff');
      } else if (d === 'peaks') {
        if (i % 2) {
          disc(c, x, y, 8, 4, P.far);
          disc(c, x - 1, y - 2, 7, 3, '#ffffff');
        } else {
          c.fillStyle = '#9fd0ee';
          c.fillRect(x - 4, y - 6, 9, 7);
          c.fillStyle = '#d8f0ff';
          c.fillRect(x - 4, y - 6, 9, 2);
          c.fillRect(x - 4, y - 6, 2, 7);
        }
      } else {
        tri(c, x - 2, y, 3, 9, P.ink);
        tri(c, x + 3, y, 2, 6, '#ff9ad0');
        tri(c, x - 2, y, 1, 7, '#b8fff4');
      }
    };
    if (map) {
      // A path winds through the middle of the field, where the Tamas walk.
      const pathCol = {
          trees: '#ecdca4',
          town: '#ece2c8',
          pines: '#b99a6a',
          sea: mix(P.ground[0], '#ffffff', 0.55),
          palms: '#e9c98a',
          clouds: '#fbe6f6',
          peaks: '#cfeafa',
          craters: '#4a40a8',
        }[P.deco],
        edge = mix(pathCol, P.ink, 0.35),
        at = (x) => Math.floor(h * 0.565 + Math.sin(x / 47) * 13 + Math.sin(x / 19) * 4);
      for (let x = 0; x < w; x++) {
        const y = at(x);
        c.fillStyle = edge;
        c.fillRect(x, y - 1, 1, 14);
        c.fillStyle = pathCol;
        c.fillRect(x, y, 1, 12);
      }
      // Surface marks distinguish a town walkway from sand ripples, snow and soft ground.
      c.fillStyle = mix(pathCol, edge, 0.65);
      for (let x = 0; x < w; x += 9 + Math.floor(rnd() * 8)) {
        const y = at(x) + 3 + Math.floor(rnd() * 6);
        if (P.deco === 'town') {
          c.fillRect(x, y, 7, 1);
          c.fillRect(x + (fid === 'tama' ? 2 : 5), y + 1, 1, 3);
        } else if (under || P.deco === 'palms' || P.deco === 'clouds') {
          c.fillRect(x, y, 3, 1);
          c.fillRect(x + 3, y - 1, 4, 1);
        } else if (space || P.deco === 'peaks') {
          c.fillRect(x, y, 4, 1);
          c.fillRect(x + 4, y + 1, 1, 1);
          c.fillRect(x + 5, y + 2, 2, 1);
        } else c.fillRect(x, y, 2, 1);
      }
      for (let i = 0; i < 34; i++) {
        const x = 10 + Math.floor(rnd() * (w - 20)),
          y = hz + 22 + Math.floor(rnd() * (h * 0.82 - hz - 22));
        // Reserve the whole roaming band, including the tops of foreground scenery.
        if (y < h * 0.48 || y > h * 0.68) thing(x, y, i);
      }
      // A stream (a trench, a gap in the clouds, a crack of light) and big shapes along the front edge.
      c.fillStyle = under ? mix(P.ground[1], P.far, 0.35) : space ? P.ink : P.deco === 'clouds' ? P.sky[1] : P.deco === 'peaks' ? '#bfe6fa' : '#8fd8f6';
      for (let x = 0; x < w; x++) c.fillRect(x, Math.floor(h * 0.86 + Math.sin(x / 38) * 9), 1, 8);
      for (let i = 0; i < 9; i++) disc(c, rnd() * w, h * (0.95 + rnd() * 0.05), 18 + rnd() * 10, 16, P.ink);
    } else {
      // Something in each lower corner, to frame the Tama.
      thing(13 + Math.floor(rnd() * 8), h - 8 - Math.floor(rnd() * 10), 0);
      thing(w - 14 - Math.floor(rnd() * 8), h - 12 - Math.floor(rnd() * 12), 1);
      if (kind === 'far') thing(Math.floor(w * 0.3 + rnd() * w * 0.4), hz + 16 + Math.floor(rnd() * 8), 2);
    }
    if (map) {
      for (let x = 54; x < w; x += 148) {
        landmark(c, fid, x, hz + 6, tod === 2);
        fieldEdge(c, fid, x + 33, hz + 19);
      }
    } else {
      const x = landmarkX(fid, w);
      landmark(c, fid, x, hz + 6, tod === 2);
      if (w >= 88) {
        const edgeX = kind === 'far' ? x + (x < w / 2 ? 30 : -30) : w - x;
        fieldEdge(c, fid, edgeX, hz + 12);
      }
    }
    /* light */
    const tint = dull
      ? variant === 6
        ? null
        : variant === 3
          ? 'rgba(110,112,128,.46)'
          : 'rgba(150,154,170,.34)'
      : tod === 1
        ? 'rgba(255,128,48,.26)'
        : null;
    // Night is moonlight, not a wash of one colour over the day (which turned sand and snow to mud).
    if (tod === 2) moonlight(c, w, h, dull);
    else if (tint) {
      c.fillStyle = tint;
      c.fillRect(0, 0, w, h);
    }
    if (tod === 2 && !under) {
      const top = Math.max(6, hz - 30);
      for (let i = 0; i < (w * top) / 260; i++) {
        c.fillStyle = ['#ffffff', '#ffe07a', '#b7dcff'][Math.floor(rnd() * 3)];
        c.fillRect(Math.floor(rnd() * w), Math.floor(rnd() * top), 1, 1);
      }
      if (!space && !dull)
        every(320, (x) => {
          const y = Math.round(top * 0.4) + 6;
          c.fillStyle = '#fff6c4';
          for (let py = -7; py <= 7; py++) for (let px = -7; px <= 7; px++) {
            if (px * px + py * py <= 49 && (px - 3) ** 2 + (py + 2) ** 2 > 42) c.fillRect(x + 24 + px, y + py, 1, 1);
          }
        });
    }
  }
  function stars(c, w, h, seed, deep = '#141a52') {
    c.fillStyle = deep;
    c.fillRect(0, 0, w, h);
    const rnd = seeded(seed);
    for (let i = 0; i < (w * h) / 260; i++) {
      c.fillStyle = ['#ffffff', '#ffe07a', '#9dd2ff', '#6f7bd6'][Math.floor(rnd() * 4)];
      c.fillRect(Math.floor(rnd() * w), Math.floor(rnd() * h), 1, 1);
    }
  }
  function globe(c, cx, cy, r, sea, land, seed) {
    disc(c, cx, cy, r + 1, r + 1, '#1c2a6a');
    disc(c, cx, cy, r, r, sea);
    const rnd = seeded(seed);
    c.save();
    c.beginPath();
    c.arc(cx + 0.5, cy + 0.5, r, 0, 7);
    c.clip();
    for (let i = 0; i < 4 + (seed % 5); i++) disc(c, cx + (rnd() - 0.5) * r * 1.7, cy + (rnd() - 0.6) * r * 1.5, r * (0.25 + rnd() * 0.3), r * (0.18 + rnd() * 0.2), land);
    disc(c, cx - r * 0.35, cy - r * 0.45, r * 0.3, r * 0.16, 'rgba(255,255,255,.45)');
    c.restore();
  }
  // My Lab in guide graphics: a plain room of our own (a window, a shelf, a desk, a plant), in nine colour themes,
  // and a workshop for the Craft Room.
  const ROOMS = [
    ['#cfeeff', '#b4dff6', '#f6e3b8', '#e2cb96', '#3a8fe0'],
    ['#ffe0ec', '#ffcbe0', '#fff3d6', '#eed9aa', '#ee6fb6'],
    ['#dff6e0', '#c4eaca', '#f2e6c8', '#dccda4', '#3dae5b'],
    ['#efe4ff', '#dccdf8', '#fff0d8', '#e8d8ae', '#8f74c4'],
    ['#fff3c4', '#ffe596', '#f6e3b8', '#e2cb96', '#f08a38'],
    ['#d8f4f4', '#b6e8e6', '#eef7ff', '#cfe2f2', '#39c6c0'],
    ['#2c2c70', '#3a3a8c', '#4a40a8', '#5c52bc', '#38d6c8'],
    ['#ffe6d6', '#ffd2b8', '#fff3d6', '#eed9aa', '#e8705f'],
    ['#e6ecf4', '#d0dae8', '#f4f4f4', '#dadada', '#6f7bd6'],
  ];
  function paintRoom(c, w, h, theme) {
    const craft = theme < 0,
      [wall, trim, floor, line, accent] = craft ? ['#ffe9d2', '#ffd6b0', '#e9c9a0', '#d2b086', '#f08a38'] : ROOMS[theme % ROOMS.length],
      fy = Math.floor(h * 0.64);
    c.fillStyle = wall;
    c.fillRect(0, 0, w, fy);
    c.fillStyle = trim;
    for (let x = 7; x < w; x += 16) c.fillRect(x, 0, 2, fy - 7);
    c.fillRect(0, fy - 7, w, 7);
    c.fillStyle = floor;
    c.fillRect(0, fy, w, h - fy);
    c.fillStyle = line;
    for (let y = fy + 9, i = 0; y < h; y += 11, i++) {
      c.fillRect(0, y, w, 1);
      for (let x = (i % 2) * 22 + 10; x < w; x += 44) c.fillRect(x, y - 10, 1, 10);
    }
    // a rug
    disc(c, w / 2, fy + (h - fy) * 0.55, w * 0.3, (h - fy) * 0.3, accent);
    disc(c, w / 2, fy + (h - fy) * 0.55, w * 0.3 - 4, (h - fy) * 0.3 - 3, mix(accent, '#ffffff', 0.55));
    if (craft) {
      // a board of tools and a bench with pots of paint
      box(c, 10, 26, 60, 34, '#e8d2a8', '#8a5a2b', 3);
      c.fillStyle = '#8a5a2b';
      for (let i = 0; i < 4; i++) c.fillRect(20 + i * 13, 32, 2, 14 + (i % 2) * 6);
      c.fillStyle = '#9aa3ad';
      for (let i = 0; i < 4; i++) c.fillRect(18 + i * 13, 30, 6, 4);
      box(c, w - 78, fy - 24, 70, 10, '#c98a3f', '#8a5a2b', 2);
      c.fillStyle = '#8a5a2b';
      c.fillRect(w - 74, fy - 14, 4, 14);
      c.fillRect(w - 16, fy - 14, 4, 14);
      ['#e8456b', '#f2b632', '#3dae5b', '#3a8fe0', '#b79af2'].forEach((col, i) => {
        c.fillStyle = '#ffffff';
        c.fillRect(w - 72 + i * 13, fy - 33, 9, 9);
        c.fillStyle = col;
        c.fillRect(w - 71 + i * 13, fy - 33, 7, 4);
      });
      return;
    }
    // a window with a bit of sky (kept clear of the two labels at the top of the screen)
    box(c, 10, 27, 44, 30, '#9fdcff', '#ffffff', 3);
    puff(c, 26, 37, 6, '#ffffff');
    c.fillStyle = '#ffffff';
    c.fillRect(31, 28, 2, 28);
    c.fillRect(11, 41, 42, 2);
    // a shelf of bottles and books
    c.fillStyle = mix(trim, '#6a4a2b', 0.5);
    c.fillRect(w - 62, 44, 54, 3);
    ['#e8456b', '#3dae5b', '#f2b632'].forEach((col, i) => {
      c.fillStyle = '#ffffff';
      c.fillRect(w - 57 + i * 10, 29, 3, 4);
      c.fillStyle = col;
      c.fillRect(w - 59 + i * 10, 33, 7, 11);
    });
    ['#3a8fe0', '#ee6fb6', '#8f74c4', '#f08a38'].forEach((col, i) => {
      c.fillStyle = col;
      c.fillRect(w - 27 + i * 5, 31 + (i % 2) * 2, 4, 13 - (i % 2) * 2);
    });
    // a desk with a screen
    const dx = Math.round(w / 2) - 34;
    box(c, dx, fy - 20, 56, 9, '#d9a866', '#8a5a2b', 2);
    c.fillStyle = '#8a5a2b';
    c.fillRect(dx + 4, fy - 11, 4, 11);
    c.fillRect(dx + 48, fy - 11, 4, 11);
    box(c, dx + 15, fy - 39, 26, 18, accent, '#1c2a4a', 2);
    c.fillStyle = 'rgba(255,255,255,.55)';
    c.fillRect(dx + 19, fy - 35, 10, 2);
    c.fillRect(dx + 19, fy - 31, 16, 2);
    c.fillStyle = '#1c2a4a';
    c.fillRect(dx + 26, fy - 21, 4, 2);
    // a plant
    c.fillStyle = '#b9783a';
    c.fillRect(w - 26, fy - 12, 12, 10);
    disc(c, w - 20, fy - 18, 8, 6, '#3dae5b');
    disc(c, w - 23, fy - 22, 4, 4, '#58cf7c');
    disc(c, w - 16, fy - 21, 4, 3, '#58cf7c');
  }
  // Minigames in guide graphics: backdrops and pieces painted from simple shapes of our own (a kitchen wall, an ice
  // sheet, a dome over a dish, a round baby face). They stand in for a part; they are not copies of the device's pictures.
  const dark = (col, t) => mix(col, '#1c2a4a', t),
    light = (col, t) => mix(col, '#ffffff', t);
  // A ball with a darker rim and a shine.
  function ball(c, x, y, r, col) {
    disc(c, x, y, r, r, dark(col, 0.3));
    disc(c, x - 1, y - 1, r - 1, r - 1, col);
    disc(c, x - r * 0.36, y - r * 0.42, Math.max(1, r * 0.26), Math.max(1, r * 0.18), light(col, 0.65));
  }
  // A rocket of our own: a white body with a red nose and fins, a round window, and a flame that flickers by frame.
  function rocketArt(c, w, h, f, k = 1) {
    const cx = Math.floor(w / 2),
      top = Math.floor(h * 0.16),
      bodyH = 30 * k,
      hw = 7 * k,
      out = '#1c2a6a';
    // flame first, so the nozzle sits over it
    const flame = [12, 16, 10, 14][f % 4] * k;
    disc(c, cx, top + bodyH + 4 * k + flame / 2, 4 * k, flame / 2, '#f08a38');
    disc(c, cx, top + bodyH + 3 * k + flame / 3, 2.5 * k, flame / 3, '#ffe07a');
    // fins
    for (const side of [-1, 1])
      for (let i = 0; i < 9 * k; i++) {
        c.fillStyle = i < k ? out : '#e8456b';
        c.fillRect(cx + side * (hw - 1) + (side < 0 ? -Math.floor(i / 2) - 1 : 0), top + bodyH - 9 * k + i, Math.floor(i / 2) + 1, 1);
      }
    // body: a capsule with an outline
    for (let y = 0; y < bodyH; y++) {
      const half = y < 10 * k ? Math.round(hw * Math.sqrt(y / (10 * k))) : hw;
      c.fillStyle = out;
      c.fillRect(cx - half - 1, top + y, half * 2 + 2, 1);
      c.fillStyle = y < 8 * k ? '#e8456b' : y > bodyH - 6 * k && y < bodyH - 3 * k ? '#e8456b' : '#f4f7ff';
      c.fillRect(cx - half, top + y, half * 2, 1);
      c.fillStyle = 'rgba(28,42,106,.16)';
      c.fillRect(cx + Math.floor(half / 2), top + y, Math.ceil(half / 2), 1); // the shaded side
    }
    // window
    disc(c, cx, top + 15 * k, 3.6 * k, 3.6 * k, out);
    disc(c, cx, top + 15 * k, 2.8 * k, 2.8 * k, '#7fd0f0');
    c.fillStyle = '#ffffff';
    c.fillRect(cx - k, top + 14 * k - k, k, k);
    // nozzle
    c.fillStyle = '#8a90a8';
    c.fillRect(cx - 3 * k, top + bodyH, 6 * k, 3 * k);
  }
  const INKLINE = '#1c2a6a';
  // A cog with teeth, turned by `turn` radians.
  function cog(c, cx, cy, r, turn, col) {
    for (let i = 0; i < 8; i++) {
      const a = turn + (i / 8) * Math.PI * 2;
      for (let k = r - 1; k <= r + 4; k++) disc(c, cx + Math.cos(a) * k, cy + Math.sin(a) * k, 3, 3, INKLINE);
    }
    disc(c, cx, cy, r + 1, r + 1, INKLINE);
    for (let i = 0; i < 8; i++) {
      const a = turn + (i / 8) * Math.PI * 2;
      for (let k = r - 1; k <= r + 3; k++) disc(c, cx + Math.cos(a) * k, cy + Math.sin(a) * k, 2, 2, col);
    }
    disc(c, cx, cy, r, r, col);
    disc(c, cx - r * 0.3, cy - r * 0.35, r * 0.45, r * 0.3, light(col, 0.45));
    disc(c, cx, cy, r * 0.42, r * 0.42, INKLINE);
    disc(c, cx, cy, r * 0.3, r * 0.3, '#eef4ff');
  }
  // A pile of three rounded tiers with a curl on top: a poop, as anyone draws one.
  function poopArt(c, cx, by, k, cols, steam) {
    const [o, m, l] = cols;
    disc(c, cx, by - 3 * k, 7 * k + 1, 3 * k + 1, INKLINE);
    disc(c, cx, by - 7 * k, 5.5 * k + 1, 2.6 * k + 1, INKLINE);
    disc(c, cx, by - 10.5 * k, 3.5 * k + 1, 2.2 * k + 1, INKLINE);
    disc(c, cx, by - 3 * k, 7 * k, 3 * k, o);
    disc(c, cx, by - 7 * k, 5.5 * k, 2.6 * k, m);
    disc(c, cx, by - 10.5 * k, 3.5 * k, 2.2 * k, o);
    c.fillStyle = INKLINE;
    c.fillRect(Math.round(cx + k), Math.round(by - 14 * k), Math.max(1, Math.round(k)), Math.round(2 * k));
    disc(c, cx - 2 * k, by - 4 * k, 2 * k, 0.8 * k, l);
    disc(c, cx - 1.5 * k, by - 8 * k, 1.6 * k, 0.7 * k, l);
    if (steam) {
      c.fillStyle = 'rgba(160,130,190,.75)';
      for (let i = 0; i < 3; i++) c.fillRect(Math.round(cx - 4 * k + i * 4 * k + (steam % 2)), Math.round(by - 17 * k - (i % 2) * k), 1, Math.round(2 * k));
    }
  }
  // A soft, shaded cloud.
  function cloudArt(c, cx, cy, r, f = 0) {
    const bob = [0, 1, 0][f % 3];
    puff(c, cx, cy + 2 + bob, r + 1, '#9fbde8');
    puff(c, cx, cy + bob, r, '#ffffff');
    puff(c, cx - r * 0.3, cy - r * 0.25 + bob, r * 0.55, '#ffffff');
    disc(c, cx - r * 0.35, cy - r * 0.4 + bob, r * 0.35, r * 0.18, 'rgba(255,255,255,1)');
    c.fillStyle = 'rgba(159,189,232,.55)';
    c.fillRect(Math.round(cx - r * 0.9), Math.round(cy + r * 0.42 + bob), Math.round(r * 1.8), 1);
  }
  // A saucer with a glass dome and lights round its rim.
  function ufoArt(c, w, h, f = 0) {
    const cx = w / 2,
      cy = h * 0.58,
      rx = w * 0.44,
      ry = h * 0.2;
    disc(c, cx, cy - ry * 0.9, rx * 0.42 + 1, ry * 1.5 + 1, INKLINE);
    disc(c, cx, cy - ry * 0.9, rx * 0.42, ry * 1.5, '#a9f0ea');
    disc(c, cx - rx * 0.14, cy - ry * 1.5, rx * 0.12, ry * 0.5, '#ffffff');
    disc(c, cx, cy, rx + 1, ry + 1, INKLINE);
    disc(c, cx, cy, rx, ry, '#ee6fb6');
    disc(c, cx, cy - ry * 0.35, rx * 0.92, ry * 0.5, '#ffb1dc');
    disc(c, cx, cy + ry * 0.45, rx * 0.8, ry * 0.4, '#b04a8a');
    for (let i = 0; i < 5; i++) {
      const x = Math.round(cx - rx * 0.7 + (i * rx * 1.4) / 4);
      c.fillStyle = (i + f) % 2 ? '#fff6a8' : '#ffe07a';
      c.fillRect(x - 1, Math.round(cy), 2, 2);
    }
  }
  // Something big by the walking trail, in each field's look, standing on the point (w / 2, base).
  function walkBlock(c, w, h, fid) {
    const P = SCENES[fid] || SCENES.land,
      cx = w / 2,
      base = 52;
    const trunk = () => {
      c.fillStyle = INKLINE;
      c.fillRect(cx - 4, base - 16, 8, 17);
      c.fillStyle = '#9a6a3a';
      c.fillRect(cx - 3, base - 16, 6, 16);
      c.fillStyle = '#7a4a2b';
      c.fillRect(cx + 1, base - 16, 2, 16);
    };
    const shadow = () => disc(c, cx, base + 1, 16, 3, 'rgba(20,30,90,.18)');
    switch (P.deco) {
      case 'pines':
        shadow();
        trunk();
        for (const [y, hw, ht] of [[base - 10, 18, 16], [base - 20, 14, 15], [base - 30, 10, 14], [base - 38, 6, 10]]) {
          tri(c, cx, y + 1, hw + 1, ht + 1, INKLINE);
          tri(c, cx, y, hw, ht, P.ink);
          tri(c, cx - 2, y, Math.round(hw * 0.6), Math.round(ht * 0.8), P.far);
        } // prettier-ignore
        break;
      case 'palms':
        shadow();
        for (let i = 0; i < 34; i++) {
          c.fillStyle = INKLINE;
          c.fillRect(cx - 3 + Math.round((i * i) / 160), base - i, 6, 1);
          c.fillStyle = i % 5 ? '#c98a3f' : '#a8703a';
          c.fillRect(cx - 2 + Math.round((i * i) / 160), base - i, 4, 1);
        }
        for (const [dx, dy] of [[-1, 0.15], [1, 0.15], [-0.85, -0.45], [0.85, -0.45], [0, -0.95], [-0.4, 0.5], [0.45, 0.5]])
          for (let i = 1; i < 16; i++) disc(c, cx + 7 + dx * i, base - 36 + dy * i + (i * i) / 30, 2.2 - i / 12, 1.6, i % 2 ? '#2fa85a' : '#58cf7c'); // prettier-ignore
        disc(c, cx + 7, base - 34, 3, 3, '#8a5a2b');
        break;
      case 'sea':
        shadow();
        disc(c, cx, base - 7, 17, 10, INKLINE);
        disc(c, cx, base - 8, 16, 9, '#8a9ab8');
        disc(c, cx - 4, base - 11, 9, 5, '#b4c2d8');
        for (const [x0, col] of [[cx - 9, '#ff7da8'], [cx + 6, '#ffa07a']])
          for (let i = 0; i < 18; i++) {
            const y = base - 14 - i;
            c.fillStyle = col;
            c.fillRect(x0 + Math.round(Math.sin(i / 3) * 2), y, 3, 1);
            if (i % 6 === 3) c.fillRect(x0 + 3, y, 4, 2);
          } // prettier-ignore
        PIECES.weed(c, cx + 14, base - 4, P, 1.4);
        break;
      case 'clouds':
        for (const [x, y, r] of [[cx, base - 8, 15], [cx - 6, base - 20, 12], [cx + 5, base - 32, 10], [cx - 2, base - 42, 8]]) {
          puff(c, x, y + 2, r + 1, '#c9b2ee');
          puff(c, x, y, r, '#ffffff');
        } // prettier-ignore
        break;
      case 'peaks':
        shadow();
        tri(c, cx, base + 1, 22, 44, INKLINE);
        tri(c, cx, base, 21, 42, '#a8d4ec');
        tri(c, cx - 5, base, 12, 34, '#d6ecf8');
        tri(c, cx, base - 28, 9, 15, '#ffffff');
        break;
      case 'craters':
        shadow();
        for (const [dx, hgt, col] of [[-9, 26, '#38d6c8'], [8, 32, '#ff9ad0'], [0, 40, '#8f84ea'], [14, 18, '#b8fff4']]) {
          tri(c, cx + dx, base + 1, 7, hgt + 1, INKLINE);
          tri(c, cx + dx, base, 6, hgt, col);
          tri(c, cx + dx - 2, base, 2, hgt - 4, '#ffffff');
        } // prettier-ignore
        break;
      default: // a round tree
        shadow();
        trunk();
        disc(c, cx, base - 30, 21, 19, INKLINE);
        disc(c, cx, base - 30, 20, 18, P.ink);
        disc(c, cx - 3, base - 33, 16, 14, P.far);
        disc(c, cx - 8, base - 38, 6, 4, mix(P.far, '#ffffff', 0.35));
        for (const [x, y] of [[cx + 7, base - 24], [cx - 9, base - 22], [cx + 2, base - 40]]) disc(c, x, y, 2, 2, '#e8456b');
    }
  }
  const GAME_ART = {
    /* The Egg Bang: the great egg in space, cracking with light, then the burst and the flying shell */
    eggbang(c, w, h, f) {
      const cx = w >> 1,
        cy = (h >> 1) + 2,
        ry = 25;
      if (f >= 6) {
        // the moment it goes: a ball of light
        for (const [r, col] of [[25, '#ffe98a'], [21, '#fff29a'], [15, '#fffbd6'], [9, '#ffffff']]) disc(c, cx, cy - 2, r, r, col);
        return;
      }
      const half = (y) => {
        const u = (y - cy) / ry;
        return Math.abs(u) >= 1 ? -1 : 19.5 * Math.sqrt(1 - u * u) * (u < 0 ? 1 + u * 0.2 : 1);
      };
      // where the crack runs, from the middle outwards: more of it with every frame
      const crack = [[-17, -1], [-12, 4], [-7, -3], [-2, 5], [3, -2], [8, 4], [13, -3], [18, 1]],
        shown = [0, 2, 4, 6, 7, 7][f],
        from = Math.max(0, 3 - Math.ceil(shown / 2)),
        to = Math.min(crack.length - 1, 4 + Math.floor(shown / 2));
      for (let y = cy - ry; y <= cy + ry; y++) {
        const hw = half(y);
        if (hw < 0) continue;
        const x0 = Math.round(cx - hw),
          x1 = Math.round(cx + hw);
        for (let x = x0; x <= x1; x++) {
          const u = (x - cx) / 19.5,
            v = (y - cy) / ry,
            edge = x === x0 || x === x1 || half(y - 1) < 0 || half(y + 1) < 0;
          let col = u * 0.75 + v * 0.65 > 0.62 ? '#b9a8ec' : u * 0.75 + v * 0.65 > 0.25 ? '#dccff8' : '#f6f0ff';
          // a scatter of small stars, the egg's own markings
          const gx = Math.floor((x + 3) / 9),
            gy = Math.floor((y + (gx % 2) * 5) / 10),
            px = (x + 3) % 9,
            py = (y + (gx % 2) * 5) % 10;
          if ((px === 4 && py > 2 && py < 6) || (py === 4 && px > 2 && px < 6)) col = (gx + gy) % 2 ? '#f2b632' : '#7fb4f0';
          if ((u + 0.42) ** 2 + (v + 0.5) ** 2 < 0.03) col = '#ffffff';
          c.fillStyle = edge ? '#1c2a6a' : col;
          c.fillRect(x, y, 1, 1);
        }
      }
      if (!shown) return;
      const line = (pts, col, wide) => {
        c.fillStyle = col;
        for (let i = 0; i < pts.length - 1; i++) {
          const [ax, ay] = pts[i],
            [bx, by] = pts[i + 1],
            n = Math.max(Math.abs(bx - ax), Math.abs(by - ay));
          for (let k = 0; k <= n; k++) {
            const x = Math.round(cx + ax + ((bx - ax) * k) / n),
              y = Math.round(cy + ay + ((by - ay) * k) / n);
            if (Math.abs(x - cx) < half(y) - 1) c.fillRect(x, y - (wide >> 1), 1, wide);
          }
        }
      };
      const run = crack.slice(from, to + 1);
      // light shows through once the crack is long, and wider as the shell gives
      if (f >= 3) line(run, '#fff29a', f >= 5 ? 5 : 3);
      if (f >= 5) line(run, '#ffffff', 3);
      else line(run, '#1c2a6a', 1);
      if (f >= 4) {
        line([crack[2], [-9, -10], [-6, -15]], '#1c2a6a', 1);
        line([crack[5], [10, 11], [7, 16]], '#1c2a6a', 1);
      }
    },
    flash(c, w, h) {
      const cx = w >> 1,
        cy = h >> 1,
        m = Math.min(w, h) / 2;
      disc(c, cx, cy, m * 0.98, m * 0.98, 'rgba(255,255,255,.16)');
      // long and short rays by turns, pale outside and white at the heart
      for (const [k, col] of [[1, '#ffe98a'], [0.82, '#fff6a8'], [0.6, '#ffffff']]) {
        c.fillStyle = col;
        c.beginPath();
        for (let i = 0; i < 32; i++) {
          const a = (i / 32) * 6.2832,
            r = m * k * (i % 2 ? 0.34 : i % 4 ? 0.62 : 0.9);
          c.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r);
        }
        c.fill();
      }
      disc(c, cx, cy, m * 0.3, m * 0.3, '#ffffff');
    },
    // Pieces of shell flying out from the middle, further with each of the four frames.
    shards(c, w, h, f) {
      const cx = w / 2,
        cy = h / 2;
      for (let i = 0; i < 14; i++) {
        const a = i * 0.449 + (i % 3) * 0.2,
          r = 16 + f * (11 + (i % 4) * 2) + (i % 5) * 3,
          x = Math.round(cx + Math.cos(a) * r),
          y = Math.round(cy + Math.sin(a) * r * 0.92),
          n = 3 + (i % 3);
        // a small three-cornered piece, turned by where it flies
        for (let k = 0; k < n; k++) {
          c.fillStyle = k === n - 1 || k === 0 ? '#1c2a6a' : i % 2 ? '#dccff8' : '#f6f0ff';
          c.fillRect(x + (Math.cos(a) > 0 ? k : -k), y + k - 1, n - k + 1, 1);
        }
        if (f > 1 && i % 2 === 0) {
          c.fillStyle = '#fff6a8';
          c.fillRect(Math.round(cx + Math.cos(a + 0.2) * (r - 9)), Math.round(cy + Math.sin(a + 0.2) * (r - 9)), 2, 2);
        }
      }
    },
    // A burst that opens over four frames: a bright head on every ray, a short tail behind, sinking as it fades.
    fireworks(c, w, h, f) {
      const cx = w / 2,
        cy = h / 2,
        cols = ['#ffe07a', '#ff9ac8', '#9dd2ff', '#a9f0ea'];
      if (f === 0) disc(c, cx, cy, 3, 3, '#ffffff');
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * 6.2832 + 0.26,
          r = 4 + f * Math.min(w, h) * 0.13;
        for (let k = 0; k < 3; k++) {
          const q = r - k * 3;
          if (q < 2) continue;
          c.fillStyle = k ? cols[(i + 1) % 4] : cols[i % 4];
          c.fillRect(Math.round(cx + Math.cos(a) * q), Math.round(cy + Math.sin(a) * q + f * f * 0.5), k ? 1 : 2, k ? 1 : 2);
        }
      }
    },
    // The care marks of the status and Cell screens, the same drawings as on the guide's pages (CARE_ART in meta.js)
    ic_rice(c) {
      careMark(c, 'hunger');
    },
    ic_sun(c) {
      careMark(c, 'happy');
    },
    e_sun(c, w, h, f) {
      careMark(c, 'happy', f % 2);
    },
    ic_spiral(c) {
      careMark(c, 'mistakes');
    },
    e_scribble(c, w, h, f) {
      if (f % 2) {
        c.translate(w, 0);
        c.scale(-1, 1);
      }
      stamp(c, 'm_tangle', 2, 3, 1);
    },
    /* Mood marks, drawn at the screen's own grain */
    e_note(c, w, h, f) {
      stamp(c, 'm_note', 2, f % 2 ? 0 : 1, 1);
    },
    e_heart(c, w, h, f) {
      stamp(c, 'm_heart', 2 + (f % 2 ? 1 : 0), 3 + (f % 2 ? 1 : 0), 1, f % 2 ? { R: '#ff7d9a' } : null);
    },
    e_heartbig(c, w, h, f) {
      stamp(c, 'm_heart', 5, f % 2 ? 7 : 6, 2);
    },
    e_sweat(c) {
      stamp(c, 'm_drop', 5, 2, 1);
    },
    e_drops(c) {
      stamp(c, 'm_drop', 1, 0, 1);
      stamp(c, 'm_drop', 9, 5, 1);
    },
    e_anger(c) {
      stamp(c, 'm_anger', 2, 2, 1);
    },
    e_q(c) {
      stamp(c, 'm_q', 4, 2, 1);
    },
    e_excl(c) {
      stamp(c, 'm_excl', 6, 2, 1);
    },
    e_exclbig(c) {
      stamp(c, 'm_excl', 12, 4, 2, { y: '#ff5a7a', Y: '#ffb0c0' });
    },
    // Z, then z Z, then Z drifting off: four frames of sleep.
    e_zzz(c, w, h, f) {
      const zed = (x, y, n, t, col) => {
        const one = (dx, dy, ink) => {
          c.fillStyle = ink;
          c.fillRect(x + dx, y + dy, n, t);
          c.fillRect(x + dx, y + dy + n - t, n, t);
          for (let i = t; i < n - t; i++) c.fillRect(x + dx + Math.round(((n - 1 - i) * (n - t - 1)) / (n - 1)), y + dy + i, t + 1, 1);
        };
        for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1], [-1, -1], [1, 1], [-1, 1], [1, -1]]) one(dx, dy, '#1c2a4a');
        one(0, 0, col);
      };
      f %= 4;
      if (f === 0 || f === 1) zed(1, 9, 6, 1, '#cfe6ff');
      if (f === 1 || f === 2) zed(7, 1, 8, 2, '#ffffff');
      if (f === 3) zed(8, 0, 7, 2, 'rgba(255,255,255,.55)');
    },
    /* Care: sparkles, the bath sponge, the biofuel tank */
    // A four-pointed twinkle that opens and closes over four frames.
    e_sparkle(c, w, h, f) {
      const cx = w >> 1,
        cy = h >> 1,
        r = [2, 4, 6, 4][f % 4],
        lit = f % 4 === 2;
      c.fillStyle = '#f2b632';
      c.fillRect(cx - r - 1, cy, r * 2 + 3, 1);
      c.fillRect(cx, cy - r - 1, 1, r * 2 + 3);
      if (r > 2) c.fillRect(cx - 2, cy - 2, 5, 5);
      c.fillStyle = '#ffe98a';
      c.fillRect(cx - r, cy, r * 2 + 1, 1);
      c.fillRect(cx, cy - r, 1, r * 2 + 1);
      if (r > 2) c.fillRect(cx - 1, cy - 1, 3, 3);
      c.fillStyle = '#ffffff';
      c.fillRect(cx - (lit ? 2 : 1), cy, lit ? 5 : 3, 1);
      c.fillRect(cx, cy - (lit ? 2 : 1), 1, lit ? 5 : 3);
    },
    sponge(c, w, h) {
      const x = 4,
        y = 9;
      box(c, x, y, 24, 16, '#ffe07a', '#b9783a', 4);
      c.fillStyle = '#fff3b8';
      c.fillRect(x + 4, y + 2, 14, 2);
      c.fillStyle = '#eab94a';
      c.fillRect(x + 3, y + 12, 18, 2);
      // the holes of a sponge
      for (const [dx, dy, d] of [[6, 6, 2], [12, 8, 1], [17, 5, 2], [10, 11, 1], [19, 10, 1], [4, 10, 1], [15, 12, 1]]) {
        c.fillStyle = '#d99a34';
        c.fillRect(x + dx, y + dy, d, d);
      }
    },
    // The biofuel tank, this site's own: a glass jar under a lid. The heap inside grows with the fuel (four frames).
    tank(c, w, h, f) {
      const navy = '#1c2a4a',
        ox = (w - 96) >> 1,
        oy = (h - 96) >> 1;
      box(c, ox + 40, oy + 2, 16, 9, '#c9d6ea', navy, 3);
      box(c, ox + 16, oy + 8, 64, 13, '#eef3fa', navy, 4);
      c.fillStyle = '#ff8ac0';
      c.fillRect(ox + 20, oy + 14, 56, 2);
      box(c, ox + 11, oy + 19, 74, 74, '#cfeaff', navy, 9);
      box(c, ox + 14, oy + 22, 68, 68, '#e6f6ff', '#a9d6f2', 7);
      // the heap, from the floor of the jar upwards
      const rows = [[3], [5, 3], [5, 4, 3], [5, 5, 4, 3, 2]][Math.max(0, Math.min(3, f))];
      rows.forEach((n, k) => {
        for (let i = 0; i < n; i++) stamp(c, 'poop', ox + 48 - Math.round((n * 13) / 2) + i * 13 + (k % 2), oy + 76 - k * 9, 2, { n: '#a86a2c', N: k % 2 ? '#f2c85a' : '#e8b548' });
      });
      // light on the glass, and marks up one side
      c.fillStyle = 'rgba(255,255,255,.85)';
      c.fillRect(ox + 17, oy + 28, 2, 40);
      c.fillRect(ox + 21, oy + 28, 1, 14);
      c.fillStyle = '#7fb6dc';
      for (const y of [38, 54, 70]) c.fillRect(ox + 74, oy + y, 6, 1);
    },
    /* Tama Play pieces */
    g_flag(c, w, h, f, pal) {
      // a pole on the left, the cloth waving to its right; frame 1 hangs down, frame 2 flies
      const cloth = pal ? ['#ffffff', '#d9e4f2'] : ['#e8456b', '#c0304f'],
        up = f === 2 || f === 0;
      c.fillStyle = INKLINE;
      c.fillRect(5, 1, 4, h - 1);
      c.fillStyle = '#f2c98a';
      c.fillRect(6, 2, 2, h - 2);
      disc(c, 7, 2, 2.5, 2.5, INKLINE);
      disc(c, 7, 2, 1.5, 1.5, '#ffe07a');
      if (up) {
        for (let x = 0; x < 32; x++) {
          const wave = Math.round(Math.sin(x / 5 + f * 1.3) * 2),
            y0 = 4 + wave,
            hgt = 15 - Math.floor(x / 12);
          c.fillStyle = INKLINE;
          c.fillRect(9 + x, y0 - 1, 1, hgt + 2);
          c.fillStyle = Math.sin(x / 5 + f * 1.3) > 0.4 ? cloth[1] : cloth[0];
          c.fillRect(9 + x, y0, 1, hgt);
        }
      } else {
        // hanging down the pole: the outline first, then the cloth inside it
        const widthAt = (y) => 9 - Math.floor(y / 5) + Math.round(Math.sin(y / 4) * 1.2);
        c.fillStyle = INKLINE;
        for (let y = 0; y < 24; y++) c.fillRect(9, 3 + y, widthAt(Math.min(y, 21)) + 1, 1);
        for (let y = 1; y < 22; y++) {
          c.fillStyle = y % 6 < 2 ? cloth[1] : cloth[0];
          c.fillRect(9, 3 + y, widthAt(y) - 1, 1);
        }
      }
    },
    g_ufosm: (c, w, h, f) => ufoArt(c, w, h, f),
    g_ufo: (c, w, h, f) => ufoArt(c, w, h, f),
    ufo: (c, w, h, f) => ufoArt(c, w, h, f),
    shiroufo: (c, w, h, f) => ufoArt(c, w, h, f),
    g_arrow(c, w, h) {
      // a bold arrow pointing left (the game turns it round for the right)
      const cy = h / 2;
      for (let pass = 0; pass < 2; pass++) {
        const col = pass ? '#ee4f9a' : INKLINE,
          g = pass ? 0 : 1;
        c.fillStyle = col;
        for (let i = 0; i < 18; i++) c.fillRect(6 + i - g, cy - i - g, 1, i * 2 + 1 + g * 2); // the head
        c.fillRect(23 - g, cy - 7 - g, 20 + g * 2, 15 + g * 2); // the shaft
      }
      c.fillStyle = '#ffb1dc';
      c.fillRect(24, cy - 5, 17, 3);
      for (let i = 4; i < 16; i++) c.fillRect(8 + i, cy - i + 2, 1, 2);
    },
    ca_mark(c, w, h) {
      // a pointer that marks the place on the gauge
      for (let i = 0; i < 7; i++) {
        c.fillStyle = INKLINE;
        c.fillRect(w / 2 - 7 + i, 2 + i, 15 - i * 2, 1);
        c.fillStyle = '#ffe07a';
        if (i < 6) c.fillRect(w / 2 - 5 + i, 3 + i, 11 - i * 2, 1);
      }
      c.fillStyle = INKLINE;
      c.fillRect(w / 2 - 1, 9, 3, 6);
    },
    ca_gauge(c, w, h) {
      // a track from blue to red, the red end to aim for
      box(c, 2, h / 2 - 7, w - 4, 14, '#ffffff', INKLINE, 4);
      const cols = ['#3a8fe0', '#39c6c0', '#6ad24a', '#f2c200', '#f08a38', '#e8456b'];
      for (let x = 5; x < w - 5; x++) {
        c.fillStyle = cols[Math.min(cols.length - 1, Math.floor(((x - 5) / (w - 10)) * cols.length))];
        c.fillRect(x, h / 2 - 4, 1, 8);
      }
      c.fillStyle = 'rgba(255,255,255,.45)';
      c.fillRect(6, h / 2 - 4, w - 12, 2);
      c.fillStyle = INKLINE;
      for (let x = 16; x < w - 8; x += 12) c.fillRect(x, h / 2 + 2, 1, 2);
      c.fillStyle = '#ffe07a';
      c.fillRect(Math.round(w * 0.86), h / 2 - 6, 1, 12);
    },
    /* the walking trail: something by the path in each field, a ghost and a treasure chest */
    walkghost(c, w, h, f) {
      const cx = w / 2,
        top = 5;
      for (let y = 0; y < 22; y++) {
        const half = y < 9 ? Math.round(9 * Math.sqrt(y / 9 + 0.05)) : 9;
        c.fillStyle = INKLINE;
        c.fillRect(cx - half - 1, top + y, half * 2 + 2, 1);
        c.fillStyle = y > 14 ? '#dbe7ff' : '#ffffff';
        c.fillRect(cx - half, top + y, half * 2, 1);
      }
      for (let i = 0; i < 4; i++) {
        const x = cx - 9 + i * 5 + (f % 2);
        disc(c, x + 2, top + 22, 2.6, 2, INKLINE);
        disc(c, x + 2, top + 21.5, 2, 1.5, '#dbe7ff');
      }
      c.fillStyle = INKLINE;
      c.fillRect(cx - 5, top + 8, 3, 4);
      c.fillRect(cx + 2, top + 8, 3, 4);
      c.fillRect(cx - 1, top + 14, 2, 2);
      c.fillStyle = '#ffb1dc';
      c.fillRect(cx - 7, top + 12, 2, 1);
      c.fillRect(cx + 5, top + 12, 2, 1);
    },
    walkchest(c, w, h) {
      box(c, 4, 12, w - 8, 16, '#c98a3f', INKLINE, 2);
      box(c, 4, 6, w - 8, 9, '#e0a050', INKLINE, 4);
      c.fillStyle = '#f2c200';
      c.fillRect(5, 14, w - 10, 2);
      c.fillRect(w / 2 - 2, 12, 4, 7);
      c.fillStyle = INKLINE;
      c.fillRect(w / 2 - 1, 15, 2, 2);
      c.fillStyle = 'rgba(255,255,255,.5)';
      c.fillRect(7, 8, 8, 1);
      stamp(c, 'star', w - 9, 0, 1, { y: '#ffe07a', Y: '#ffffff' });
    },
    /* the shadow that comes for a Tama at death's door: a dark spirit of this site's own */
    grim(c, w, h, f) {
      const cx = w / 2,
        k = w / 32;
      for (let y = 0; y < 26 * k; y++) {
        const half = Math.round(y < 10 * k ? 10 * k * Math.sqrt(y / (10 * k) + 0.04) : 10 * k + (y - 10 * k) * 0.15);
        c.fillStyle = '#0c0a2a';
        c.fillRect(Math.round(cx - half - 1), Math.round(2 * k + y), half * 2 + 2, 1);
        c.fillStyle = y < 8 * k ? '#3a2a6a' : '#2a1f52';
        c.fillRect(Math.round(cx - half), Math.round(2 * k + y), half * 2, 1);
      }
      for (let i = 0; i < 4; i++) disc(c, cx - 9 * k + i * 6 * k + (f % 2), 28 * k, 2.5 * k, 2 * k, '#2a1f52');
      disc(c, cx, 12 * k, 6 * k, 4.5 * k, '#0c0a2a');
      c.fillStyle = '#ffe14a';
      c.fillRect(Math.round(cx - 4 * k), Math.round(11 * k), Math.max(1, Math.round(2 * k)), Math.max(1, Math.round(2 * k)));
      c.fillRect(Math.round(cx + 2 * k), Math.round(11 * k), Math.max(1, Math.round(2 * k)), Math.max(1, Math.round(2 * k)));
    },
    grimsm: (c, w, h, f) => GAME_ART.grim(c, w, h, f),
    /* Lab game pieces */
    meteor(c, w, h, f) {
      const k = w / 32,
        cx = w * 0.58,
        cy = h * 0.62;
      // a fiery tail behind it, flickering by frame
      for (let i = 0; i < 6; i++) {
        const t = i / 6;
        disc(c, cx - (4 + i * 3) * k, cy - (4 + i * 3) * k, (6 - i * 0.8 + (f % 2) * 0.6) * k, (5 - i * 0.7) * k, i < 2 ? '#ffe07a' : i < 4 ? '#f08a38' : 'rgba(232,69,107,' + (0.7 - t * 0.5) + ')');
      }
      disc(c, cx, cy, 8 * k + 1, 7 * k + 1, INKLINE);
      disc(c, cx, cy, 8 * k, 7 * k, '#9a7a5a');
      disc(c, cx - 2 * k, cy - 2 * k, 5 * k, 4 * k, '#b8946a');
      disc(c, cx + 2 * k, cy + 2 * k, 2 * k, 1.5 * k, '#6a5038');
      disc(c, cx - 3 * k, cy + 2 * k, 1.5 * k, 1.2 * k, '#6a5038');
      disc(c, cx + 3 * k, cy - 3 * k, 1.2 * k, 1 * k, '#6a5038');
    },
    bigmeteor: (c, w, h, f) => GAME_ART.meteor(c, w, h, f),
    glove(c, w, h) {
      // a boxing glove, its thumb tucked in
      disc(c, 17, 13, 11, 10, INKLINE);
      disc(c, 17, 13, 10, 9, '#e8456b');
      disc(c, 9, 17, 5, 5, INKLINE);
      disc(c, 9, 17, 4, 4, '#d0304f');
      disc(c, 14, 8, 5, 3, '#ff8fa6');
      box(c, 10, 21, 15, 9, '#ffffff', INKLINE, 2);
      c.fillStyle = '#d9e4f2';
      c.fillRect(12, 26, 11, 2);
    },
    boom(c, w, h, f) {
      const cx = w / 2,
        cy = h / 2,
        r = f ? 13 : 9;
      c.fillStyle = f ? '#f08a38' : '#ffe07a';
      c.beginPath();
      for (let i = 0; i < 16; i++) {
        const a = (i / 16) * Math.PI * 2,
          rr = i % 2 ? r * 0.55 : r;
        c.lineTo(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr);
      }
      c.fill();
      disc(c, cx, cy, r * 0.45, r * 0.45, f ? '#ffe07a' : '#ffffff');
      if (f) for (let i = 0; i < 6; i++) disc(c, cx + Math.cos(i) * (r + 2), cy + Math.sin(i * 1.3) * (r + 2), 1.5, 1.5, 'rgba(255,255,255,.8)');
    },
    coin(c, w, h) {
      const cx = w / 2,
        cy = h / 2,
        r = Math.min(10, Math.floor(Math.min(w, h) / 2) - 1);
      disc(c, cx, cy, r, r, INKLINE);
      disc(c, cx, cy, r - 1, r - 1, '#f2b632');
      disc(c, cx, cy, Math.max(2, r - 2.5), Math.max(2, r - 2.5), '#ffd24a');
      disc(c, cx, cy, Math.max(1.5, r - 3.5), Math.max(1.5, r - 3.5), '#ffe07a');
      if (r >= 9) stamp(c, 'star', cx - 3, cy - 3, 1, { y: '#f2b632', Y: '#fff3b0' });
      else {
        // Embossed Gotchi 'G' on 16x16 coin badges
        c.fillStyle = '#c97e12';
        c.fillRect(cx - 2, cy - 3, 4, 1);
        c.fillRect(cx - 3, cy - 2, 1, 4);
        c.fillRect(cx - 2, cy + 2, 4, 1);
        c.fillRect(cx + 1, cy, 1, 2);
        c.fillRect(cx, cy, 2, 1);
      }
      disc(c, cx - r * 0.38, cy - r * 0.45, Math.max(1, r * 0.2), 1, '#ffffff');
    },
    gcoin: (c, w, h, f) => GAME_ART.coin(c, w, h, f),
    cl_kite(c, w, h) {
      const cx = 14,
        cy = 12;
      c.fillStyle = INKLINE;
      c.beginPath();
      c.moveTo(cx, cy - 11);
      c.lineTo(cx + 9, cy);
      c.lineTo(cx, cy + 12);
      c.lineTo(cx - 9, cy);
      c.fill();
      [['#e8456b', 0], ['#f2c200', 1], ['#3a8fe0', 2], ['#3dae5b', 3]].forEach(([col, q]) => {
        c.fillStyle = col;
        c.beginPath();
        const pts = [[cx, cy], [cx, cy - 10], [cx + 8, cy], [cx, cy + 11], [cx - 8, cy]];
        c.moveTo(cx, cy);
        c.lineTo(pts[1 + q][0], pts[1 + q][1]);
        c.lineTo(pts[1 + ((q + 1) % 4)][0], pts[1 + ((q + 1) % 4)][1]);
        c.fill();
      }); // prettier-ignore
      c.fillStyle = INKLINE;
      for (let i = 0; i < 12; i++) c.fillRect(cx + Math.round(Math.sin(i / 2) * 2), cy + 12 + i, 1, 1);
      [[0, 16], [1, 21]].forEach(([i, y]) => {
        c.fillStyle = i ? '#3a8fe0' : '#e8456b';
        c.fillRect(cx - 2, cy + y - 12 + 8, 5, 2);
      });
    },
    c_poo(c, w, h, f) {
      poopArt(c, w / 2, h - 5, w / 22, ['#8a5a2b', '#a8703a', '#d9a866'], f + 1);
    },
    poop(c, w, h, f, pal) {
      poopArt(c, w / 2, h - 1 + (f % 2), w / 22, pal ? ['#4a3a52', '#5f4d6a', '#8a7a9a'] : ['#8a5a2b', '#a8703a', '#d9a866'], 0);
    },
    poopmd: (c, w, h, f) => GAME_ART.c_poo(c, w, h, f),
    pooplg: (c, w, h, f) => GAME_ART.c_poo(c, w, h, f),
    cloud: (c, w, h) => cloudArt(c, w / 2, h / 2, w * 0.3),
    ridecloud: (c, w, h, f) => cloudArt(c, w / 2, h * 0.6, w * 0.32, f),
    c_planet(c, w, h, f) {
      planetLive(c, 'trees', 4, Math.floor(w / 2), Math.floor(h / 2), f * 2, { plain: true, sad: f === 3 });
      if (f === 1) {
        c.globalAlpha = 0.4;
        disc(c, w / 2, h / 2, 22, 22, '#ffffff');
        c.globalAlpha = 1;
      }
    },
    /* My Lab: the bird that carries the researcher, the eggs from a hunt, and the job's rooftop */
    l_dodo(c, w, h, f) {
      const cx = w / 2,
        cy = h * 0.56,
        r = w * 0.3;
      // wings, up in one frame and down in the other
      const wing = (side) => {
        const wx = cx + side * r * 0.85,
          wy = cy + (f ? r * 0.3 : -r * 0.45);
        disc(c, wx, wy, r * 0.42 + 2, r * 0.26 + 2, INKLINE);
        disc(c, wx, wy, r * 0.42, r * 0.26, '#ffc8a0');
        disc(c, wx - side * 4, wy - 2, r * 0.25, r * 0.12, '#ffe2cc');
      };
      wing(-1);
      wing(1);
      disc(c, cx, cy, r + 3, r * 0.92 + 3, INKLINE);
      disc(c, cx, cy, r, r * 0.92, '#fff0a8');
      disc(c, cx, cy + r * 0.35, r * 0.7, r * 0.45, '#ffffff');
      disc(c, cx - r * 0.35, cy - r * 0.4, r * 0.3, r * 0.18, '#ffffff');
      // face, looking ahead (to the right)
      disc(c, cx + r * 0.38, cy - r * 0.18, 5, 6, INKLINE);
      disc(c, cx + r * 0.38 - 1, cy - r * 0.18 - 2, 2, 2, '#ffffff');
      disc(c, cx + r * 0.2, cy + r * 0.12, 6, 3, '#ffa0b8');
      c.fillStyle = INKLINE;
      c.beginPath();
      c.moveTo(cx + r * 0.6, cy - r * 0.02);
      c.lineTo(cx + r * 1.05, cy + r * 0.08);
      c.lineTo(cx + r * 0.6, cy + r * 0.2);
      c.fill();
      c.fillStyle = '#f08a38';
      c.beginPath();
      c.moveTo(cx + r * 0.62, cy + r * 0.01);
      c.lineTo(cx + r * 0.98, cy + r * 0.08);
      c.lineTo(cx + r * 0.62, cy + r * 0.16);
      c.fill();
      // a tuft on top, and feet tucked under
      disc(c, cx - 2, cy - r * 0.98, 4, 6, '#fff0a8');
      c.fillStyle = '#f08a38';
      c.fillRect(cx - 10, cy + r * 0.9, 6, 4);
      c.fillRect(cx + 4, cy + r * 0.9, 6, 4);
    },
    l_egg(c, w, h) {
      disc(c, w / 2, h / 2 + 1, 10, 13, INKLINE);
      disc(c, w / 2, h / 2 + 1, 9, 12, '#fff6e0');
      disc(c, w / 2 - 3, h / 2 - 4, 3, 2, '#9fe08a');
      disc(c, w / 2 + 4, h / 2 + 3, 3, 2, '#ffb1cc');
      disc(c, w / 2 - 2, h / 2 + 6, 2, 2, '#9dd2ff');
      disc(c, w / 2 - 4, h / 2 - 7, 2, 2, '#ffffff');
    },
    l_bg1(c, w, h) {
      // a rooftop under the sky: a pad where the UFO charges, and a running track that makes the power
      bands(c, w, 0, h * 0.7, ['#7fc8f2', '#a8dcf8', '#d8f2ff'], 8);
      puff(c, 30, 20, 9, '#ffffff');
      puff(c, 122, 30, 7, '#ffffff');
      c.fillStyle = '#9fb8d0';
      for (let i = 0; i < 6; i++) c.fillRect(i * 28, Math.round(h * 0.52) - (i % 2) * 10, 22, 40);
      c.fillStyle = '#b8cde0';
      for (let i = 0; i < 6; i++) for (let k = 0; k < 4; k++) c.fillRect(i * 28 + 4 + (k % 2) * 9, Math.round(h * 0.56) - (i % 2) * 10 + Math.floor(k / 2) * 8, 4, 4);
      bands(c, w, h * 0.7, h, ['#c9d3e0', '#aeb9c9'], 3);
      c.fillStyle = '#8f9bb0';
      c.fillRect(0, Math.round(h * 0.7), w, 2);
      // the running track under the runner
      box(c, 14, 108, 52, 10, '#4a5068', INKLINE, 3);
      c.fillStyle = '#6a7090';
      for (let x = 18; x < 62; x += 6) c.fillRect(x, 111, 3, 3);
      // the cable, and the pad the UFO sits over
      c.fillStyle = '#2a3a6a';
      c.fillRect(66, 112, 40, 2);
      c.fillRect(104, 104, 2, 10);
      disc(c, 110, 104, 30, 6, INKLINE);
      disc(c, 110, 103, 29, 5, '#e0e8f4');
      disc(c, 110, 103, 20, 3, '#ffe07a');
      c.fillStyle = INKLINE;
      for (let a = 0; a < 6.3; a += 0.8) c.fillRect(Math.round(110 + Math.cos(a) * 24), Math.round(103 + Math.sin(a) * 4), 2, 1);
    },
    /* the evolution: rays turning behind, and bursts of fireworks */
    evobg(c, w, h) {
      c.fillStyle = '#ffe9a8';
      c.fillRect(0, 0, w, h);
      for (let i = 0; i < 16; i++) {
        c.fillStyle = i % 2 ? '#ffd27a' : '#ffb8d8';
        c.beginPath();
        c.moveTo(w / 2, h / 2);
        const a0 = (i / 16) * Math.PI * 2,
          a1 = ((i + 0.55) / 16) * Math.PI * 2;
        c.lineTo(w / 2 + Math.cos(a0) * w, h / 2 + Math.sin(a0) * w);
        c.lineTo(w / 2 + Math.cos(a1) * w, h / 2 + Math.sin(a1) * w);
        c.fill();
      }
    },
    glow(c, w, h) {
      [['rgba(255,255,255,.18)', 0.5], ['rgba(255,255,255,.25)', 0.38], ['rgba(255,255,255,.35)', 0.27], ['rgba(255,255,255,.5)', 0.17]].forEach(([col, k]) => disc(c, w / 2, h / 2, w * k, h * k, col)); // prettier-ignore
    },
    fireworks(c, w, h, f) {
      const cols = ['#ffe07a', '#ff9ac8', '#9dd2ff', '#8fe08a'],
        r = [6, 14, 22, 26][f % 4];
      for (let i = 0; i < 16; i++) {
        const a = (i / 16) * Math.PI * 2,
          x = w / 2 + Math.cos(a) * r,
          y = h / 2 + Math.sin(a) * r;
        c.fillStyle = cols[i % 4];
        if (f < 3) {
          c.fillRect(Math.round(x), Math.round(y), 2, 2);
          c.globalAlpha = 0.5;
          c.fillRect(Math.round(w / 2 + Math.cos(a) * r * 0.7), Math.round(h / 2 + Math.sin(a) * r * 0.7), 1, 1);
          c.globalAlpha = 1;
        } else if (i % 2) c.fillRect(Math.round(x), Math.round(y + 2), 1, 1);
      }
      if (f === 0) disc(c, w / 2, h / 2, 3, 3, '#ffffff');
    },
    /* Lab mode's six rooms, as pictures of this site's own */
    lab2(c, w, h, f) {
      // Shop: a stall with a striped awning and goods on the counter
      c.fillStyle = INKLINE;
      c.fillRect(7, 12, 4, 32);
      c.fillRect(37, 12, 4, 32);
      c.fillStyle = '#d9a866';
      c.fillRect(8, 13, 2, 30);
      c.fillRect(38, 13, 2, 30);
      box(c, 3, 29, 42, 16, '#ffe2b0', INKLINE, 3);
      c.fillStyle = '#f2c98a';
      c.fillRect(5, 37, 38, 2);
      ball(c, 14, 26, 4, '#e8456b');
      ball(c, 24, 25, 5, '#f2b632');
      ball(c, 34, 26, 4, '#3dae5b');
      c.fillStyle = INKLINE;
      c.fillRect(3, 4, 42, 10);
      for (let i = 0; i < 6; i++) {
        const col = i % 2 ? '#ffffff' : '#e8456b',
          sag = f === 1 && i % 2 ? 1 : 0;
        c.fillStyle = col;
        c.fillRect(4 + i * 7, 5, 7, 8);
        disc(c, 7 + i * 7, 13 + sag, 3, 2.5, INKLINE);
        disc(c, 7 + i * 7, 12 + sag, 3, 2.2, col);
      }
      // the price tag swings
      const sw = [0, 1, -1][f % 3];
      c.fillStyle = INKLINE;
      c.fillRect(23 + sw, 15, 1, 5);
      box(c, 19 + sw * 2, 19, 10, 7, '#fff3a8', INKLINE, 2);
      c.fillStyle = '#c98a3f';
      c.fillRect(23 + sw * 2, 21, 2, 3);
    },
    lab3(c, w, h, f) {
      // Mini Games: a handheld game with a little star bouncing on its screen
      box(c, 9, 3, 30, 42, '#7fd0f0', INKLINE, 6);
      c.fillStyle = 'rgba(255,255,255,.45)';
      c.fillRect(12, 5, 2, 36);
      box(c, 13, 7, 22, 17, '#2a3a7a', INKLINE, 2);
      c.fillStyle = '#4a5ab0';
      c.fillRect(15, 20, 18, 2);
      stamp(c, 'star', 17 + f * 4, 10 + (f === 1 ? -1 : 2), 1);
      c.fillStyle = INKLINE;
      c.fillRect(13, 31, 9, 3);
      c.fillRect(16, 28, 3, 9);
      ball(c, 30, 33, 2.6, '#e8456b');
      ball(c, 35, 29, 2.6, '#f2b632');
      c.fillStyle = 'rgba(28,42,106,.45)';
      for (let i = 0; i < 3; i++) c.fillRect(27 + i * 3, 40, 1, 3);
    },
    lab1(c, w, h, f) {
      // Help: a speech bubble with a question mark, and a heart
      const bob = f === 1 ? -1 : 0;
      box(c, 4, 5 + bob, 40, 29, '#ffffff', INKLINE, 9);
      for (let i = 0; i < 6; i++) {
        c.fillStyle = INKLINE;
        c.fillRect(12 + i, 33 + bob + i, 7 - i, 1);
        c.fillStyle = '#ffffff';
        if (i < 5) c.fillRect(13 + i, 32 + bob + i, 5 - i, 1);
      }
      c.fillStyle = '#3a8fe0';
      c.fillRect(20, 11 + bob, 9, 3);
      c.fillRect(27, 13 + bob, 3, 5);
      c.fillRect(23, 18 + bob, 5, 3);
      c.fillRect(23, 21 + bob, 3, 3);
      c.fillRect(23, 26 + bob, 3, 3);
      stamp(c, 'heart', 33, 32 + (f === 2 ? -1 : 0), 2);
    },
    lab0(c, w, h, f) {
      // Information: an open book, and a round "i"
      const lift = f === 1 ? 1 : 0;
      for (let i = 0; i < 18; i++) {
        c.fillStyle = INKLINE;
        c.fillRect(4 + i, 14 + Math.round(i * 0.2), 1, 26);
        c.fillRect(43 - i, 14 + Math.round(i * 0.2) - (i > 9 ? lift : 0), 1, 26);
        c.fillStyle = i ? '#fffdf2' : INKLINE;
        if (i) c.fillRect(4 + i, 15 + Math.round(i * 0.2), 1, 24);
        if (i) c.fillRect(43 - i, 15 + Math.round(i * 0.2) - (i > 9 ? lift : 0), 1, 24);
      }
      c.fillStyle = '#3a8fe0';
      c.fillRect(22, 18, 4, 24);
      c.fillStyle = 'rgba(28,42,106,.3)';
      for (let k = 0; k < 4; k++) {
        c.fillRect(8, 22 + k * 4, 10, 1);
        c.fillRect(30, 22 + k * 4, 10, 1);
      }
      ball(c, 37, 10, 7, '#3dae5b');
      c.fillStyle = '#ffffff';
      c.fillRect(36, 5, 2, 2);
      c.fillRect(36, 8, 2, 6);
    },
    lab4(c, w, h, f) {
      // Lab Log: a notebook with a doodle, and a pencil writing
      box(c, 8, 4, 30, 40, '#fff6e0', INKLINE, 3);
      c.fillStyle = INKLINE;
      for (let y = 8; y < 42; y += 6) c.fillRect(6, y, 5, 2);
      c.fillStyle = '#ffb1cc';
      c.fillRect(14, 4, 3, 40);
      c.fillStyle = 'rgba(58,143,224,.35)';
      for (let y = 12; y < 42; y += 5) c.fillRect(18, y, 17, 1);
      disc(c, 26, 20, 6, 5, '#ffd84a');
      c.fillStyle = INKLINE;
      c.fillRect(24, 19, 1, 2);
      c.fillRect(28, 19, 1, 2);
      c.fillRect(25, 23, 3, 1);
      const px = 33 + [0, -2, -1][f % 3],
        py = 26 + [0, 2, 1][f % 3];
      for (let i = 0; i < 14; i++) {
        c.fillStyle = INKLINE;
        c.fillRect(px + i, py + 12 - i, 3, 2);
        c.fillStyle = i < 2 ? '#3a3a3a' : i < 4 ? '#ffd9a0' : i < 12 ? '#f2b632' : '#ee6fb6';
        c.fillRect(px + i, py + 12 - i, 2, 1);
      }
    },
    lab5(c, w, h, f) {
      // Settings: two cogs that turn together
      cog(c, 20, 21, 10, f * 0.39, '#9dd2ff');
      cog(c, 35, 35, 6, -f * 0.65 + 0.4, '#f2b632');
    },
    /* the Cell view's germ and vitamin */
    // Frame 0 scowls. Frame 1 squints, knocked out, as it flies off the screen (sim.js, drawGerms).
    germ(c, w, h, f) {
      const cx = w / 2,
        cy = h / 2 + 1,
        r = 9,
        hit = f % 2 === 1;
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2 + (hit ? 0.39 : 0),
          x = Math.round(cx + Math.cos(a) * (r + 3)),
          y = Math.round(cy + Math.sin(a) * (r + 3));
        c.fillStyle = '#6a2a8a';
        c.fillRect(Math.round(cx + Math.cos(a) * (r + 1)), Math.round(cy + Math.sin(a) * (r + 1)), 1, 1);
        disc(c, x, y, 1.5, 1.5, '#d04ab8');
      }
      disc(c, cx, cy, r + 1, r + 1, '#6a2a8a');
      disc(c, cx, cy, r, r, hit ? '#c06ad8' : '#b04ad0');
      disc(c, cx - 3, cy - 3, 3, 2, '#d68ae8');
      c.fillStyle = '#1c2a4a';
      if (hit) {
        // eyes screwed shut: > <
        for (const [dx, dy] of [[-6, -3], [-5, -2], [-4, -1], [-5, 0], [-6, 1]]) {
          c.fillRect(cx + dx, cy + dy, 1, 1);
          c.fillRect(cx - dx - 1, cy + dy, 1, 1);
        }
        c.fillRect(cx - 2, cy + 3, 4, 3);
        c.fillStyle = '#ff9ac8';
        c.fillRect(cx - 1, cy + 4, 2, 1);
        return;
      }
      // a cross little face
      c.fillStyle = '#ffffff';
      c.fillRect(cx - 5, cy - 2, 3, 3);
      c.fillRect(cx + 2, cy - 2, 3, 3);
      c.fillStyle = '#1c2a4a';
      c.fillRect(cx - 4, cy - 1, 2, 2);
      c.fillRect(cx + 3, cy - 1, 2, 2);
      c.fillRect(cx - 5, cy - 4, 3, 1);
      c.fillRect(cx + 2, cy - 4, 3, 1);
      c.fillRect(cx - 6, cy - 5, 2, 1);
      c.fillRect(cx + 4, cy - 5, 2, 1);
      c.fillRect(cx - 2, cy + 4, 4, 1);
      c.fillRect(cx - 3, cy + 5, 1, 1);
      c.fillRect(cx + 2, cy + 5, 1, 1);
    },
    vitamin(c, w, h) {
      // a capsule, half orange and half cream, lying at a slant
      for (let i = -9; i <= 9; i++) {
        const x = w / 2 + i * 0.8,
          y = h / 2 - i * 0.55;
        disc(c, x, y, 5, 5, '#1c2a6a');
      }
      for (let i = -8; i <= 8; i++) {
        const x = w / 2 + i * 0.8,
          y = h / 2 - i * 0.55;
        disc(c, x, y, 4, 4, i < 0 ? '#f08a38' : '#fff3d6');
      }
      c.fillStyle = 'rgba(255,255,255,.75)';
      for (let i = -6; i <= 6; i += 2) c.fillRect(Math.round(w / 2 + i * 0.8 - 1), Math.round(h / 2 - i * 0.55 - 3), 2, 1);
    },
    /* backdrops */
    v_bg(c, w, h) {
      // a warm sky that joins up top to bottom, since it scrolls
      bands(c, w, 0, h, ['#ffb59c', '#ffa48e', '#ff9a88', '#ffa48e', '#ffb59c'], 10);
      const rnd = seeded(41);
      for (let i = 0; i < 7; i++) {
        const x = Math.floor(rnd() * w),
          y = Math.floor(rnd() * h),
          r = 6 + Math.floor(rnd() * 5);
        for (const dy of [0, -h, h]) puff(c, x, y + dy, r, 'rgba(255,255,255,.5)');
      }
      c.fillStyle = 'rgba(255,255,255,.85)';
      for (let i = 0; i < 18; i++) c.fillRect(Math.floor(rnd() * w), Math.floor(rnd() * h), 1, 1);
    },
    k_bg(c, w, h) {
      // a tiled kitchen wall above a wooden counter
      c.fillStyle = '#fff5df';
      c.fillRect(0, 0, w, h);
      const rnd = seeded(7);
      for (let i = 0; i < 10; i++) {
        c.fillStyle = ['#ffe6c6', '#ffdce8', '#dff1fb'][i % 3];
        c.fillRect(Math.floor(rnd() * 8) * 16, Math.floor(rnd() * 6) * 16, 16, 16);
      }
      c.fillStyle = '#f1dfba';
      for (let y = 0; y < h - 22; y += 16) c.fillRect(0, y, w, 1);
      for (let x = 0; x < w; x += 16) c.fillRect(x, 0, 1, h - 22);
      c.fillStyle = '#b9783a';
      c.fillRect(0, h - 24, w, 3);
      c.fillStyle = '#e2b877';
      c.fillRect(0, h - 21, w, 21);
      c.fillStyle = '#d2a465';
      for (let x = 10; x < w; x += 31) c.fillRect(x, h - 21, 1, 21);
    },
    d_bg(c, w, h) {
      // a dusty attic: striped wall, skirting, floorboards
      c.fillStyle = '#e6f2fa';
      c.fillRect(0, 0, w, h);
      c.fillStyle = '#d6e8f4';
      for (let x = 4; x < w; x += 12) c.fillRect(x, 0, 4, h - 16);
      c.fillStyle = '#b9cfe0';
      c.fillRect(0, h - 18, w, 3);
      c.fillStyle = '#e9d2a6';
      c.fillRect(0, h - 15, w, 15);
      c.fillStyle = '#d6bb8a';
      for (let x = 14; x < w; x += 28) c.fillRect(x, h - 15, 1, 15);
    },
    cl_bg(c, w, h, f) {
      const rnd = seeded(60 + f);
      if (f === 0) {
        // the sky above the clouds
        bands(c, w, 0, h, ['#7f9cf6', '#a9b8ff', '#d6dcff'], 9);
        c.fillStyle = 'rgba(255,255,255,.8)';
        for (let i = 0; i < 14; i++) c.fillRect(Math.floor(rnd() * w), Math.floor(rnd() * h * 0.5), 1, 1);
        return;
      }
      if (f === 1) {
        // thin high cloud
        c.fillStyle = 'rgba(255,255,255,.35)';
        for (let i = 0; i < 5; i++) c.fillRect(Math.floor(rnd() * (w - 40)), 8 + i * 9 + Math.floor(rnd() * 5), 26 + Math.floor(rnd() * 30), 2);
        return;
      }
      // four panels that scroll past: banks of cloud along the bottom, each with its own towers
      for (let x = -6; x < w + 12; x += 17) puff(c, x + Math.floor(rnd() * 6), h - 6 - Math.floor(rnd() * 5), 13 + Math.floor(rnd() * 5), '#e9e4ff');
      for (let i = 0; i < 1 + (f % 3); i++) {
        const x = 16 + Math.floor(rnd() * (w - 32)),
          top = h - 34 - Math.floor(rnd() * 26);
        for (let y = h - 8; y > top; y -= 9) puff(c, x + Math.floor(rnd() * 5) - 2, y, 9 + Math.floor(rnd() * 4), '#f4f1ff');
      }
      for (let x = -4; x < w + 10; x += 15) puff(c, x + Math.floor(rnd() * 5), h - 1 - Math.floor(rnd() * 3), 11 + Math.floor(rnd() * 4), '#ffffff');
    },
    f_bg: (c, w, h) => paintScene(c, w, h, 'water', 0, 'far'),
    fr_bg: (c, w, h) => paintScene(c, w, h, 'land', 0, 'far'),
    fr_bg1: (c, w, h) => paintScene(c, w, h, 'forest', 0, 'far'),
    cu_bg(c, w, h) {
      // a sheet of ice with the rings of the house in the middle
      bands(c, w, 0, h, ['#e8f8ff', '#d6f0fc', '#c8e8f8'], 7);
      [
        [34, '#3a8fe0'],
        [26, '#f4fbff'],
        [17, '#e8456b'],
        [8, '#f4fbff'],
      ].forEach(([r, col]) => disc(c, w / 2, 62, r, Math.round(r * 0.8), col));
      c.fillStyle = 'rgba(58,143,224,.5)';
      c.fillRect(w / 2, 0, 1, h);
      c.fillRect(0, 100, w, 1);
      const rnd = seeded(23);
      c.fillStyle = '#ffffff';
      for (let i = 0; i < 40; i++) c.fillRect(Math.floor(rnd() * w), Math.floor(rnd() * h), 2 + Math.floor(rnd() * 3), 1);
    },
    ph_bg(c, w, h) {
      // a photo wall: dotted paper above a floor
      c.fillStyle = '#ffd0e2';
      c.fillRect(0, 0, w, h);
      c.fillStyle = '#ffe2ee';
      for (let y = 5, i = 0; y < h - 26; y += 10, i++) for (let x = (i % 2) * 6 + 3; x < w; x += 12) c.fillRect(x, y, 2, 2);
      c.fillStyle = '#f29ac0';
      c.fillRect(0, h - 28, w, 3);
      c.fillStyle = '#ffeef5';
      c.fillRect(0, h - 25, w, 25);
      c.fillStyle = '#f8d6e4';
      for (let x = 12; x < w; x += 26) c.fillRect(x, h - 25, 1, 25);
    },
    es_bg: (c, w, h) => stars(c, w, h, 5, '#0d1140'),
    co_bg(c, w, h) {
      // a stage: deep hall, curtains at the sides, a row of lamps, boards underfoot
      bands(c, w, 0, h - 28, ['#231a6a', '#3a2f9a', '#4a3aae'], 7);
      c.fillStyle = '#7a4a2b';
      c.fillRect(0, h - 28, w, 28);
      c.fillStyle = '#93602f';
      for (let y = h - 26; y < h; y += 7) c.fillRect(0, y, w, 1);
      for (const x0 of [0, w - 12]) {
        c.fillStyle = '#b0306a';
        c.fillRect(x0, 0, 12, h - 24);
        c.fillStyle = '#d04a86';
        for (let x = x0 + 2; x < x0 + 12; x += 4) c.fillRect(x, 0, 1, h - 26);
      }
      c.fillStyle = '#8a245a';
      c.fillRect(0, 0, w, 6);
      for (let x = 20, i = 0; x < w - 14; x += 18, i++) disc(c, x, 8, 2, 2, ['#ffe07a', '#ff9ad0', '#7fe6f0'][i % 3]);
    },
    do_bg(c, w, h) {
      // a bakery: three shelves for the racks, a counter with a checked edge
      c.fillStyle = '#fff1c4';
      c.fillRect(0, 0, w, h);
      c.fillStyle = '#ffe7a4';
      for (let x = 0; x < w; x += 16) c.fillRect(x, 0, 8, h - 34);
      for (const y of [25, 49, 73]) {
        c.fillStyle = '#b9783a';
        c.fillRect(0, y + 3, w, 2);
        c.fillStyle = '#e2b877';
        c.fillRect(0, y, w, 3);
      }
      c.fillStyle = '#ffffff';
      c.fillRect(0, h - 34, w, 6);
      c.fillStyle = '#ee6fb6';
      for (let x = 0; x < w; x += 12) c.fillRect(x, h - 34, 6, 6);
      c.fillStyle = '#ffd98a';
      c.fillRect(0, h - 28, w, 28);
    },
    /* Feeding the babies: a nursery with two shelves and six round faces */
    m_room(c, w, h) {
      c.fillStyle = '#cfeeff';
      c.fillRect(0, 0, w, h);
      c.fillStyle = '#e6f7ff';
      for (let y = 6, i = 0; y < h; y += 11, i++) for (let x = (i % 2) * 8 + 4; x < w; x += 16) c.fillRect(x, y, 2, 2);
      // bunting along the top
      c.fillStyle = '#ffffff';
      c.fillRect(0, 2, w, 1);
      for (let x = 2, i = 0; x < w; x += 12, i++) downTri(c, x + 5, 3, 4, 6, ['#ff9ac0', '#ffe07a', '#8fe0c8', '#b79af2'][i % 4]);
    },
    m_floor(c, w, h) {
      c.fillStyle = '#fff0d0';
      c.fillRect(0, 0, w, h);
      c.fillStyle = '#f0dcb0';
      for (let y = 10; y < h; y += 12) c.fillRect(0, y, w, 1);
    },
    m_shelf: (c, w, h) => plank(c, w, 14),
    m_shelf2: (c, w, h) => plank(c, w, 26),
    m_baby(c, w, h, f, pal) {
      const col = ['#ffd84a', '#ffe9a0', '#ff9a8a', '#9fe08a', '#ffb1dc', '#c8a9ff'][pal] || '#ffe9a0',
        cx = w / 2,
        cy = h / 2 + 3 - (f === 3 ? 2 : 0),
        crying = f === 2 || f === 4;
      disc(c, cx, h - 5, 13, 2, 'rgba(28,42,74,.18)');
      ball(c, cx, cy, 17, col);
      c.fillStyle = dark(col, 0.35);
      c.fillRect(cx - 1, cy - 21, 2, 4);
      c.fillRect(cx + 1, cy - 22, 2, 2);
      if (pal % 2) c.fillRect(cx - 3, cy - 21, 2, 2);
      for (const sx of [-10, 10]) disc(c, cx + sx, cy + 4, 3, 2, 'rgba(255,110,140,.5)');
      c.fillStyle = '#1c2a4a';
      if (crying) {
        for (const sd of [-1, 1]) {
          const ex = cx + sd * 6;
          c.fillRect(ex - 2, cy - 3, 4, 1);
          c.fillRect(ex - 1 + sd, cy - 2, 2, 1);
          c.fillRect(ex - 2, cy - 1, 4, 1);
        }
      } else if (f === 1 || f === 3) {
        c.fillRect(cx - 8, cy - 1, 5, 1);
        c.fillRect(cx + 4, cy - 1, 5, 1);
        if (f === 3) for (const x of [-8, -4, 4, 8]) c.fillRect(cx + x, cy - 2, 1, 1);
      } else {
        c.fillRect(cx - 8, cy - 3, 4, 4);
        c.fillRect(cx + 5, cy - 3, 4, 4);
        c.fillStyle = '#ffffff';
        c.fillRect(cx - 7, cy - 3, 1, 1);
        c.fillRect(cx + 6, cy - 3, 1, 1);
      }
      c.fillStyle = crying ? '#b0306a' : '#1c2a4a';
      if (crying) {
        c.fillRect(cx - 3, cy + 5, 7, f === 2 ? 5 : 4);
        c.fillStyle = '#7fd0ff';
        c.fillRect(cx - 13, cy + (f === 4 ? 4 : 1), 2, 3);
        c.fillRect(cx + 12, cy + (f === 4 ? 2 : 5), 2, 3);
      } else if (f === 3) {
        c.fillRect(cx - 4, cy + 5, 9, 1);
        c.fillRect(cx - 3, cy + 6, 7, 2);
        stamp(c, 'star', cx + 11, cy - 20, 1);
      } else c.fillRect(cx - 2, cy + 6, 5, 1);
    },
    /* Space Jump follows its own route through stars and moons, with an atlas beacon at the top. */
    jumpSky(c, w, h) {
      stars(c, w, h, 83, '#172548');
      globe(c, 100, 34, 10, '#596398', '#8586b5', 22);
      disc(c, 16, 85, 3, 3, '#726c9a');
      c.fillStyle = '#bdc6ef';
      c.fillRect(26, 19, 1, 5);
      c.fillRect(24, 21, 5, 1);
    },
    jumpStar(c, w, h, f) {
      stamp(c, 'star', w / 2 - 10, h / 2 - 7, 3,
        { y: '#e6a047', Y: f % 2 ? '#ffe695' : '#ffedba' });
    },
    jumpMoon(c, w, h) {
      const x = w / 2, y = h / 2 + 2;
      ball(c, x, y, 11, '#a2b6e6');
      disc(c, x + 4, y + 3, 3, 2, '#7389bd');
      disc(c, x - 2, y - 3, 2, 1, '#8499cc');
    },
    jumpRing(c, w, h) {
      const x = w / 2, y = h / 2 + 2;
      ball(c, x, y, 8, '#bda5f4');
      c.fillStyle = '#ffca82';
      for (let k = -13; k <= 13; k++) c.fillRect(x + k, y + 2 - Math.round(k / 4), 1, 2);
    },
    jumpBeacon(c, w, h, f) {
      const x = w / 2, y = h / 2;
      disc(c, x, y + 6, 13, 4, '#8393bf');
      c.fillStyle = '#e0e8ff';
      c.fillRect(x - 1, y - 9, 2, 15);
      c.fillStyle = f % 2 ? '#ffc85c' : '#ffe18a';
      c.fillRect(x + 1, y - 9, 9, 5);
      c.fillRect(x + 1, y - 4, 5, 2);
    },
    jumpRock(c, w, h, f) {
      const x = w / 2, y = h / 2;
      disc(c, x, y, 7, 6, '#eef0ff');
      disc(c, x, y, 6, 5, '#855f78');
      disc(c, x - 2 + f % 2, y - 2, 2, 1, '#e2b1c1');
    },
    /* Delivering Vitamin: landings and the capsule at the top. */
    v_fluff(c, w, h, f) {
      c.fillStyle = 'rgba(160,90,90,.25)';
      c.fillRect(w / 2 - 10, h / 2 + 9, 20, 2);
      puff(c, w / 2 + (f % 2), h / 2 + 2, 11, '#ffffff');
      disc(c, w / 2 - 4, h / 2 - 2, 3, 2, 'rgba(255,220,220,.9)');
    },
    v_bubble(c, w, h, f) {
      const r = 15 + (f % 2);
      disc(c, w / 2, h / 2, r, r, 'rgba(58,143,224,.9)');
      disc(c, w / 2, h / 2, r - 2, r - 2, 'rgba(210,240,255,.85)');
      disc(c, w / 2 - 6, h / 2 - 7, 4, 2, '#ffffff');
    },
    v_cell(c, w, h, f) {
      ball(c, w / 2, h / 2, 10, '#5fd6c8');
      disc(c, w / 2 + 2 - (f % 2), h / 2 + 1, 4, 3, '#2a9c96');
    },
    v_pill(c, w, h, f) {
      // the vitamin at the top: a two-coloured capsule
      disc(c, 10, h / 2, 7, 7, '#1c2a4a');
      disc(c, 22, h / 2, 7, 7, '#1c2a4a');
      c.fillStyle = '#1c2a4a';
      c.fillRect(10, h / 2 - 7, 12, 15);
      disc(c, 10, h / 2, 5, 5, '#e8456b');
      disc(c, 22, h / 2, 5, 5, '#fff6d6');
      c.fillStyle = '#e8456b';
      c.fillRect(10, h / 2 - 5, 6, 11);
      c.fillStyle = '#fff6d6';
      c.fillRect(16, h / 2 - 5, 6, 11);
      c.fillStyle = 'rgba(255,255,255,.7)';
      c.fillRect(8, h / 2 - 3, 12, 2);
      if (f) stamp(c, 'star', 22, 3, 1);
    },
    /* Matching games: what covers a place before it is opened */
    k_cloche(c, w, h) {
      disc(c, 16, 25, 12, 3, '#b9c4d2');
      disc(c, 16, 24, 12, 2, '#f1f4f8');
      c.save();
      c.beginPath();
      c.rect(0, 0, w, 24);
      c.clip();
      disc(c, 16, 24, 11, 13, '#8492a8');
      disc(c, 16, 24, 10, 12, '#dfe6ee');
      disc(c, 12, 17, 2, 5, '#ffffff');
      c.restore();
      disc(c, 16, 10, 2, 2, '#8492a8');
      c.fillStyle = '#f2c85a';
      c.fillRect(15, 8, 2, 2);
    },
    f_shell(c, w, h) {
      // a closed scallop
      disc(c, 12, 13, 10, 8, '#d9659a');
      disc(c, 12, 12, 9, 7, '#ffb1dc');
      c.fillStyle = '#f08ac0';
      for (const dx of [-6, -3, 0, 3, 6]) for (let i = 0; i < 9; i++) c.fillRect(Math.round(12 + (dx * (9 - i)) / 9), 19 - i - Math.round(Math.abs(dx) / 3), 1, 1);
      c.fillStyle = '#d9659a';
      c.fillRect(9, 19, 7, 2);
    },
    f_open(c, w, h) {
      // an open shell with nothing to pair
      disc(c, 12, 17, 10, 4, '#d9659a');
      disc(c, 12, 16, 9, 3, '#ffd0e6');
      disc(c, 12, 8, 9, 5, '#d9659a');
      disc(c, 12, 8, 8, 4, '#ffe6f2');
      ball(c, 12, 14, 3, '#f4f8ff');
    },
    ph_back(c, w, h) {
      box(c, 3, 3, w - 6, h - 6, '#ffffff', '#ee6fb6', 3);
      disc(c, w / 2, h / 2, 6, 6, '#3a8fe0');
      disc(c, w / 2, h / 2, 3, 3, '#bfe4ff');
      c.fillStyle = '#ee6fb6';
      c.fillRect(7, 7, 4, 2);
    },
    g_cards(c, w, h, f) {
      if (f) {
        box(c, 2, 1, w - 4, h - 2, '#ffffff', '#3a8fe0', 3);
        return fitIcon(c, ['heart', 'star', 'note', 'leaf', 'sun', 'drop'][f - 1], 0, 0, w, h, null, 8);
      }
      // the back of a card: a blue diamond pattern
      box(c, 2, 1, w - 4, h - 2, '#3a8fe0', '#1c2a6a', 3);
      c.fillStyle = '#7fc4f6';
      for (let y = 6, i = 0; y < h - 6; y += 5, i++) for (let x = 6 + (i % 2) * 3; x < w - 7; x += 6) c.fillRect(x, y, 2, 2);
      box(c, w / 2 - 5, h / 2 - 5, 10, 10, '#ffe07a', '#1c2a6a', 2);
    },
    g_table(c, w, h) {
      // a round table seen from the front
      disc(c, w / 2, h / 2 + 8, w / 2 - 6, h / 2 - 12, 'rgba(28,42,74,.2)');
      disc(c, w / 2, h / 2 + 2, w / 2 - 4, h / 2 - 9, '#a8322a');
      disc(c, w / 2, h / 2 - 1, w / 2 - 4, h / 2 - 10, '#e0584a');
      disc(c, w / 2, h / 2 - 2, w / 2 - 10, h / 2 - 14, '#ec6c5c');
    },
    /* Catch: the ball comes from the front and shrinks as it flies */
    ca_ball(c, w, h, f) {
      const r = [26, 22, 18, 14, 11, 8][f] || 8;
      ball(c, w / 2, h / 2, r, '#ff8ac0');
      c.save();
      c.beginPath();
      c.arc(w / 2, h / 2, r - 2, 0, Math.PI * 2);
      c.clip();
      c.fillStyle = '#ffffff';
      c.fillRect(0, h / 2 - Math.max(1, r >> 3) + ((f % 2) * r) / 4, w, Math.max(2, r >> 2));
      c.restore();
    },
    /* Curling: stones and blocks of ice */
    cu_red: (c, w, h) => stone(c, w, h, '#e8456b'),
    cu_yel: (c, w, h) => stone(c, w, h, '#f2c200'),
    cu_ice(c, w, h) {
      box(c, 2, 4, w - 4, h - 8, '#bfe6fa', '#6aa9d6', 3);
      c.fillStyle = '#f2fbff';
      c.fillRect(5, 7, w - 12, 3);
      c.fillRect(5, 7, 3, h - 16);
      c.fillStyle = '#9fd0ee';
      c.fillRect(w - 9, 12, 3, h - 20);
    },
    /* Escape: the dark hole on the right, smaller as the planet gets away */
    es_hole(c, w, h, f) {
      const r = 48 - f * 7; // the harder the planet pulls away, the smaller it looks
      disc(c, w - 18, 30, r + 8, Math.round((r + 8) * 0.8), 'rgba(143,116,196,.35)');
      disc(c, w - 18, 30, r + 3, Math.round((r + 3) * 0.8), '#5a3aa8');
      disc(c, w - 18, 30, r, Math.round(r * 0.8), '#1a1040');
      disc(c, w - 18, 30, Math.round(r * 0.5), Math.round(r * 0.4), '#05030f');
      c.fillStyle = '#c8a9ff';
      for (let i = 0; i < 6; i++) c.fillRect(Math.round(w - 18 + Math.cos(i * 1.05 + f) * (r + 5)), Math.round(30 + Math.sin(i * 1.05 + f) * (r + 5) * 0.8), 2, 1);
    },
    /* The one who nibbles the donuts loose: a small mouse */
    do_kuchi(c, w, h) {
      disc(c, 4, 4, 3, 3, '#8a93a3');
      disc(c, 11, 4, 3, 3, '#8a93a3');
      disc(c, 4, 4, 1, 1, '#ffb1dc');
      disc(c, 11, 4, 1, 1, '#ffb1dc');
      disc(c, 8, 9, 6, 5, '#aab2c0');
      c.fillStyle = '#1c2a4a';
      c.fillRect(5, 8, 2, 2);
      c.fillRect(10, 8, 2, 2);
      c.fillStyle = '#ff8ac0';
      c.fillRect(7, 11, 2, 1);
    },
    /* Whoever was caught in the dust: a ball of fluff with eyes */
    d_cat(c, w, h, f) {
      const cy = h / 2 + (f % 2);
      for (const [dx, dy, r] of [[0, 0, 8], [-6, 2, 4], [6, 2, 4], [-3, -6, 4], [4, -6, 3]]) disc(c, w / 2 + dx, cy + dy, r, r, '#b9a9d6'); // prettier-ignore
      disc(c, w / 2 - 1, cy - 1, 7, 6, '#d6c9ee');
      c.fillStyle = '#1c2a4a';
      c.fillRect(w / 2 - 4, cy - 2, 2, f === 2 ? 1 : 3);
      c.fillRect(w / 2 + 2, cy - 2, 2, f === 2 ? 1 : 3);
      c.fillStyle = '#ffffff';
      c.fillRect(w / 2 - 4, cy - 2, 1, 1);
      c.fillRect(w / 2 + 2, cy - 2, 1, 1);
    },
    /* Fruit: four kinds */
    fr_fruit(c, w, h, f) {
      const cx = w / 2,
        cy = h / 2 + 2;
      if (f === 2) {
        // a bunch of grapes
        for (const [dx, dy] of [[-5, -4], [0, -4], [5, -4], [-3, 1], [3, 1], [0, 6]]) ball(c, cx + dx, cy + dy, 4, '#8f74c4'); // prettier-ignore
      } else if (f === 3) {
        // a pear
        ball(c, cx, cy + 3, 8, '#b7d84a');
        ball(c, cx, cy - 4, 5, '#b7d84a');
      } else ball(c, cx, cy, 9, f ? '#f08a38' : '#e8456b'); // an orange, or an apple
      c.fillStyle = '#7a4a2b';
      c.fillRect(cx, cy - (f === 3 ? 12 : 11), 1, 3);
      if (f !== 1) {
        c.fillStyle = '#3dae5b';
        c.fillRect(cx + 1, cy - (f === 3 ? 12 : 11), 4, 2);
      }
    },
    /* Donuts: on the rack, falling, and the gap where one was taken */
    do_donut(c, w, h, f) {
      if (f === 2) return disc(c, w / 2, h / 2 + 4, 8, 2, 'rgba(120,80,30,.18)');
      const ice = f ? '#ff9ac0' : '#8a5a2b';
      disc(c, w / 2, h / 2 + 1, 10, 8, '#b9783a');
      disc(c, w / 2, h / 2, 10, 7, '#e2a45a');
      disc(c, w / 2, h / 2 - 1, 9, 5, ice);
      disc(c, w / 2, h / 2, 3, 2, '#fff1c4');
      c.fillStyle = f ? '#ffffff' : '#ffe07a';
      for (const [dx, dy] of [[-6, -2], [5, -3], [-2, -5], [6, 1], [-6, 2]]) c.fillRect(w / 2 + dx, h / 2 + dy, 2, 1); // prettier-ignore
    },
    /* Badges, shop icons, bath props, angels, stars and mood marks */
    sale(c, w, h) {
      box(c, 1, 1, w - 2, h - 2, '#e8456b', INKLINE, 3);
      c.fillStyle = '#ff85a2';
      c.fillRect(3, 2, w - 6, 1);
      c.fillStyle = '#ffd24a';
      c.fillRect(3, 7, 2, 2);
      // Crisp 5x7 pixel lettering: S A L E
      const glyphs = [
        ['.111', '1...', '.11.', '...1', '111.'],
        ['.11.', '1..1', '1111', '1..1', '1..1'],
        ['1...', '1...', '1...', '1...', '1111'],
        ['1111', '1...', '111.', '1...', '1111'],
      ];
      glyphs.forEach((rows, gi) => {
        const ox = 8 + gi * 7, oy = 5;
        rows.forEach((r, ry) => {
          for (let rx = 0; rx < r.length; rx++) {
            if (r[rx] !== '1') continue;
            c.fillStyle = '#9e1c3f';
            c.fillRect(ox + rx + 1, oy + ry + 1, 1, 1);
            c.fillStyle = gi % 2 ? '#fff6c4' : '#ffffff';
            c.fillRect(ox + rx, oy + ry, 1, 1);
          }
        });
      });
    },
    new(c, w, h) {
      box(c, 0, 0, w, h, '#ffd23f', INKLINE, 2);
      const glyphs = [
        ['1..1', '11.1', '1.11', '1..1'],
        ['111', '1..', '11.', '111'],
        ['1...1', '1.1.1', '1.1.1', '.1.1.'],
        ['1', '1', '.', '1'],
      ];
      let ox = 4;
      glyphs.forEach((rows) => {
        rows.forEach((r, ry) => {
          for (let rx = 0; rx < r.length; rx++)
            if (r[rx] === '1') {
              c.fillStyle = '#b02454';
              c.fillRect(ox + rx, 2 + ry, 1, 1);
            }
        });
        ox += rows[0].length + 2;
      });
    },
    gbag(c, w, h) {
      const cx = w >> 1;
      disc(c, cx, h - 6, 15, 3, 'rgba(20,30,90,.16)');
      // ruffled top knot
      for (const dx of [-5, 0, 5]) disc(c, cx + dx, 11, 4.5, 4.5, INKLINE);
      for (const dx of [-5, 0, 5]) disc(c, cx + dx, 11, 3.5, 3.5, '#f0c878');
      disc(c, cx, 29, 15, 14, INKLINE);
      disc(c, cx, 29, 14, 13, '#e5b55c');
      disc(c, cx - 3, 27, 10, 9, '#f6d488');
      c.fillStyle = '#e8456b';
      c.fillRect(cx - 8, 15, 16, 3);
      c.fillStyle = '#ffd24a';
      c.fillRect(cx + 5, 16, 4, 5);
      GAME_ART.coin(c, w, h + 14);
    },
    lock(c, w, h) {
      c.fillStyle = INKLINE;
      c.fillRect(4, 2, 8, 6);
      c.fillStyle = '#cfd8ea';
      c.fillRect(5, 3, 6, 5);
      c.clearRect(6, 4, 4, 4);
      c.fillStyle = INKLINE;
      c.fillRect(6, 4, 4, 1);
      box(c, 2, 7, 12, 8, '#f2b632', INKLINE, 2);
      c.fillStyle = '#ffe58a';
      c.fillRect(3, 8, 10, 1);
      c.fillStyle = INKLINE;
      c.fillRect(7, 10, 2, 3);
    },
    m_bottle(c, w, h, f) {
      const cx = w >> 1,
        k = w >= 30 ? 1.25 : 1,
        bh = Math.round(11 * k),
        bw = Math.round(5 * k),
        by = Math.round(h * 0.42);
      disc(c, cx, by - Math.round(4 * k), Math.round(2.3 * k) + 1, Math.round(3 * k) + 1, INKLINE);
      disc(c, cx, by - Math.round(4 * k), Math.round(2.3 * k), Math.round(3 * k), '#f5a962');
      box(c, cx - bw - 1, by - Math.round(2 * k), (bw + 1) * 2, Math.round(4 * k), '#ff8fb8', INKLINE, 1);
      box(c, cx - bw, by + Math.round(1 * k), bw * 2, bh, '#dff3ff', INKLINE, 3);
      const lvl = [0.85, 0.48, 0.12][f % 3],
        mh = Math.max(1, Math.round((bh - 3) * lvl));
      if (lvl > 0.15) {
        c.fillStyle = '#ffffff';
        c.fillRect(cx - bw + 1, by + Math.round(1 * k) + bh - 1 - mh, bw * 2 - 2, mh);
      }
      c.fillStyle = '#7fb6dc';
      for (let i = 1; i <= 3; i++) c.fillRect(cx + bw - 3, by + Math.round(1 * k) + Math.round((bh * i) / 4), 2, 1);
      c.fillStyle = 'rgba(255,255,255,.8)';
      c.fillRect(cx - bw + 2, by + Math.round(3 * k), 1, bh - 4);
    },
    milk: (c, w, h, f) => GAME_ART.m_bottle(c, w, h, f),
    tub(c, w, h) {
      disc(c, w / 2, 102, 48, 12, INKLINE);
      disc(c, w / 2, 102, 46, 10, '#cbeeff');
      box(c, 20, 88, 88, 22, '#f4fbff', INKLINE, 8);
      box(c, 16, 84, 96, 8, '#ffffff', INKLINE, 4);
      c.fillStyle = '#9dd8f8';
      c.fillRect(22, 86, 84, 2);
      for (const lx of [30, 92]) box(c, lx, 108, 8, 5, '#ffd24a', INKLINE, 2);
    },
    brush(c, w, h, f) {
      const dx = f % 2 ? 1 : 0;
      box(c, 2 + dx, 2, w - 6, 7, '#e0a050', INKLINE, 3);
      c.fillStyle = '#f6c98a';
      c.fillRect(4 + dx, 3, w - 10, 2);
      box(c, 3 + dx, 8, w - 8, 6, '#fff8e6', INKLINE, 1);
      c.fillStyle = '#9dd2ff';
      for (let x = 5 + dx; x < w - 6; x += 3) c.fillRect(x, 9, 1, 4);
    },
    bubbles(c, w, h) {
      for (const [x, y, r] of [[22, 78, 7], [104, 74, 8], [16, 54, 5], [110, 48, 6], [30, 30, 4], [98, 26, 5], [50, 20, 3], [80, 18, 4]]) {
        disc(c, x, y, r + 1, r + 1, '#7fc0e8');
        disc(c, x, y, r, r, 'rgba(235,250,255,.82)');
        c.fillStyle = '#ffffff';
        c.fillRect(x - Math.ceil(r * 0.4), y - Math.ceil(r * 0.4), 2, 2);
      }
    },
    angel(c, w, h, f) {
      const cx = w >> 1,
        cy = Math.round(h * 0.56),
        k = w / 32,
        flap = f % 2 ? -2 : 1;
      disc(c, cx, cy - 11 * k, 6 * k, 2.2 * k, '#f2b632');
      disc(c, cx, cy - 11 * k, 4 * k, 1 * k, '#fff8d6');
      for (const s of [-1, 1]) {
        disc(c, cx + s * 9 * k, cy - (1 - flap) * k, 5.5 * k + 1, 4 * k + 1, INKLINE);
        disc(c, cx + s * 9 * k, cy - (1 - flap) * k, 5.5 * k, 4 * k, '#eef6ff');
        disc(c, cx + s * 8 * k, cy - (2 - flap) * k, 3.5 * k, 2.2 * k, '#ffffff');
      }
      disc(c, cx, cy + 1 * k, 6.5 * k + 1, 6.5 * k + 1, INKLINE);
      disc(c, cx, cy + 1 * k, 6.5 * k, 6.5 * k, '#fff9e6');
      disc(c, cx - 2 * k, cy - 2 * k, 2.5 * k, 1.5 * k, '#ffffff');
      c.fillStyle = INKLINE;
      c.fillRect(Math.round(cx - 3 * k), Math.round(cy), Math.max(1, Math.round(k)), Math.max(1, Math.round(1.5 * k)));
      c.fillRect(Math.round(cx + 2 * k), Math.round(cy), Math.max(1, Math.round(k)), Math.max(1, Math.round(1.5 * k)));
      c.fillStyle = '#ff9ec4';
      c.fillRect(Math.round(cx - 4.5 * k), Math.round(cy + 2 * k), Math.max(1, Math.round(1.5 * k)), 1);
      c.fillRect(Math.round(cx + 3 * k), Math.round(cy + 2 * k), Math.max(1, Math.round(1.5 * k)), 1);
    },
    angelbig: (c, w, h, f) => GAME_ART.angel(c, w, h, f),
    tamastar(c, w, h, f) {
      const cx = w >> 1,
        cy = h >> 1,
        smile = f === 2;
      if (smile || f === 1) disc(c, cx, cy, 14, 14, 'rgba(255,243,168,.32)');
      for (let pass = 0; pass < 2; pass++) {
        c.fillStyle = pass ? (smile ? '#ffe066' : '#ffd24a') : INKLINE;
        c.beginPath();
        for (let i = 0; i < 10; i++) {
          const a = (i / 10) * Math.PI * 2 - Math.PI / 2,
            r = (i % 2 ? 6.2 : 12.5) + (pass ? 0 : 1.3);
          c.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r);
        }
        c.fill();
      }
      disc(c, cx - 2, cy - 3, 3.5, 2, '#fff9d2');
      c.fillStyle = INKLINE;
      if (smile) {
        c.fillRect(cx - 4, cy - 1, 2, 1);
        c.fillRect(cx + 2, cy - 1, 2, 1);
        c.fillRect(cx - 2, cy + 2, 4, 1);
        c.fillStyle = '#ff8fa8';
        c.fillRect(cx - 5, cy + 1, 2, 1);
        c.fillRect(cx + 3, cy + 1, 2, 1);
      } else {
        c.fillRect(cx - 3, cy - 1, 1, 2);
        c.fillRect(cx + 2, cy - 1, 1, 2);
      }
    },
    star3(c, w, h, f) {
      const cx = w >> 1,
        cy = h >> 1,
        sx = [1, 0.68, 0.92][f % 3];
      c.save();
      c.translate(cx, cy);
      c.scale(sx, 1);
      c.translate(-cx, -cy);
      GAME_ART.tamastar(c, w, h, f ? 1 : 0);
      c.restore();
    },
    shootstar(c, w, h, f) {
      for (let i = 7; i >= 1; i--) {
        c.fillStyle = i < 3 ? '#fff3a8' : 'rgba(165,220,255,' + (0.75 - i * 0.08).toFixed(2) + ')';
        c.fillRect(6 + i * 3, 18 - i * 2 + (f % 2), 4, 2);
      }
      stamp(c, 'star', 3, 14, 1, { y: '#ffd24a', Y: '#ffffff' });
    },
    e_bolt(c) {
      const rows = ['....kk..', '...kyyk.', '..kyyk..', '.kyyykk.', '.kkkkkyk', '...kyyk.', '..kyk...', '..kk....'];
      const map = { k: INKLINE, y: '#ffd23f' };
      rows.forEach((r, y) => {
        for (let x = 0; x < r.length; x++) if (map[r[x]]) ((c.fillStyle = map[r[x]]), c.fillRect(4 + x, 3 + y, 1, 1));
      });
    },
    e_skull(c, w, h, f) {
      const dy = f % 2;
      disc(c, 8, 7 + dy, 6, 5.5, INKLINE);
      disc(c, 8, 7 + dy, 5, 4.5, '#f2f5ff');
      box(c, 5, 10 + dy, 6, 4, '#f2f5ff', INKLINE, 1);
      c.fillStyle = INKLINE;
      c.fillRect(5, 6 + dy, 2, 2);
      c.fillRect(9, 6 + dy, 2, 2);
      c.fillRect(7, 12 + dy, 1, 2);
      c.fillRect(9, 12 + dy, 1, 2);
    },
    e_shock(c, w, h, f) {
      const cx = w >> 1,
        cy = h >> 1,
        k = f % 2 ? 1.1 : 0.92;
      c.fillStyle = INKLINE;
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2 + (f % 2) * 0.2;
        for (let r = 6; r < 13 * k; r++) c.fillRect(Math.round(cx + Math.cos(a) * r) - 1, Math.round(cy + Math.sin(a) * r) - 1, 3, 3);
      }
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2 + (f % 2) * 0.2;
        for (let r = 6; r < 12 * k; r++) {
          c.fillStyle = i % 2 ? '#ffd23f' : '#ff6b8b';
          c.fillRect(Math.round(cx + Math.cos(a) * r), Math.round(cy + Math.sin(a) * r), 2, 2);
        }
      }
    },
    e_steam(c) {
      for (const [ox, oy] of [[3, 3], [8, 1], [12, 4]]) {
        c.fillStyle = 'rgba(255,255,255,.88)';
        c.fillRect(ox, oy + 4, 2, 5);
        c.fillRect(ox + 1, oy + 1, 2, 4);
        c.fillStyle = 'rgba(180,215,245,.65)';
        c.fillRect(ox + 2, oy + 5, 1, 4);
      }
    },
    /* Minigame stage pieces & props */
    co_crowd(c, w, h, f) {
      c.fillStyle = 'rgba(22,14,68,.55)';
      c.fillRect(0, h - 18, w, 18);
      const sticks = ['#ff7ac6', '#7ce8ff', '#ffe066'];
      for (let i = 0; i < 11; i++) {
        const x = 6 + i * 11,
          bob = (i + f) % 3 === 0 ? -3 : (i + f) % 2 ? -1 : 0,
          hy = h - 15 + bob;
        disc(c, x, hy, 5, 5, '#19124a');
        disc(c, x, hy + 9, 6, 7, '#19124a');
        const wave = ((f + i) % 3) - 1;
        c.fillStyle = sticks[(i + f) % 3];
        c.fillRect(x + 4 + wave, hy - 7, 2, 6);
        c.fillStyle = '#ffffff';
        c.fillRect(x + 4 + wave, hy - 7, 1, 2);
      }
    },
    co_violin(c, w, h, f) {
      const cx = w >> 1,
        cy = h >> 1;
      disc(c, cx - 1, cy + 3, 5.5, 4.5, INKLINE);
      disc(c, cx - 1, cy - 2, 4.2, 3.5, INKLINE);
      disc(c, cx - 1, cy + 3, 4.5, 3.5, '#c97236');
      disc(c, cx - 1, cy - 2, 3.2, 2.5, '#df8848');
      c.fillStyle = INKLINE;
      c.fillRect(cx - 2, 2, 3, 7);
      c.fillStyle = '#ffe07a';
      c.fillRect(cx - 1, 3, 1, 14);
      const by = cy + (f % 2 ? -1 : 1);
      c.fillStyle = '#fff6d8';
      c.fillRect(3, by, w - 5, 1);
      c.fillStyle = '#8a4a24';
      c.fillRect(3, by + 1, w - 5, 1);
    },
    co_spot(c, w, h, f, pal = 0) {
      const col = ['rgba(255,150,200,.48)', 'rgba(255,240,140,.48)', 'rgba(120,230,240,.48)'][pal] || 'rgba(255,255,255,.4)';
      disc(c, 16, 12, 15, 5, col);
      disc(c, 16, 12, 10, 3, 'rgba(255,255,255,.45)');
    },
    co_note(c, w, h, f, pal = 0) {
      const col = ['#ff78b8', '#ffd84a', '#5ce6f6'][pal] || '#ffd84a',
        dy = f % 2 ? -1 : 0;
      disc(c, 6, 11 + dy, 3.6, 2.8, INKLINE);
      disc(c, 6, 11 + dy, 2.6, 1.8, col);
      c.fillStyle = INKLINE;
      c.fillRect(8, 3 + dy, 3, 9);
      c.fillRect(9, 3 + dy, 5, 3);
      c.fillStyle = col;
      c.fillRect(9, 4 + dy, 1, 7);
      c.fillRect(10, 4 + dy, 3, 1);
    },
    do_cup(c, w, h, f) {
      const cx = w >> 1,
        lift = f ? -1 : 0;
      disc(c, cx, 24, 13, 3.5, INKLINE);
      disc(c, cx, 23, 12, 2.5, '#e8f4ff');
      disc(c, cx + 10, 15 + lift, 4, 4, INKLINE);
      disc(c, cx + 10, 15 + lift, 2, 2, '#ffe48a');
      box(c, cx - 10, 8 + lift, 20, 15, '#ffffff', INKLINE, 4);
      c.fillStyle = '#ff8fb8';
      c.fillRect(cx - 8, 12 + lift, 16, 3);
      disc(c, cx, 9 + lift, 8, 2, '#8a5229');
      if (f) {
        c.fillStyle = '#fff6c4';
        c.fillRect(cx - 4, 3, 2, 3);
        c.fillRect(cx + 3, 2, 2, 3);
      }
    },
    d_vac(c, w, h) {
      box(c, 7, 1, w - 14, 6, '#8f9bb3', INKLINE, 2);
      box(c, 2, 5, w - 4, 9, '#ff6f8e', INKLINE, 3);
      c.fillStyle = '#ffa8be';
      c.fillRect(5, 6, w - 10, 2);
      c.fillStyle = '#ffd23f';
      c.fillRect(11, 8, w - 22, 3);
    },
    d_dust(c, w, h) {
      puff(c, w / 2, h / 2 + 2, 11, '#8c96ab');
      puff(c, w / 2, h / 2, 10, '#cfd7e6');
      disc(c, w / 2 - 4, h / 2 - 4, 4, 2, '#eef3fc');
    },
    v_chute(c, w, h) {
      const cx = w >> 1;
      box(c, cx - 18, 0, 36, 16, '#dde8f6', INKLINE, 3);
      box(c, cx - 22, 13, 44, 9, '#ff7a9e', INKLINE, 3);
      disc(c, cx, 21, 14, 3, '#2a3568');
      c.fillStyle = '#6ee068';
      c.fillRect(cx - 13, 5, 4, 4);
      c.fillStyle = '#ffe066';
      c.fillRect(cx + 9, 5, 4, 4);
    },
    v_imp(c, w, h, f) {
      const cx = w >> 1,
        cy = h >> 1;
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2 + (f % 2) * 0.35;
        disc(c, cx + Math.cos(a) * 8, cy + Math.sin(a) * 8, 2.2, 2.2, INKLINE);
      }
      disc(c, cx, cy, 7.5, 7, INKLINE);
      disc(c, cx, cy, 6.5, 6, '#9b5de5');
      c.fillStyle = '#ffe066';
      c.fillRect(cx - 4, cy - 2, 2, 2);
      c.fillRect(cx + 2, cy - 2, 2, 2);
    },
    cl_goal(c, w, h) {
      c.fillStyle = INKLINE;
      c.fillRect(8, 12, 6, h - 14);
      c.fillRect(w - 14, 12, 6, h - 14);
      c.fillStyle = '#fff6d8';
      c.fillRect(9, 13, 4, h - 16);
      c.fillRect(w - 13, 13, 4, h - 16);
      box(c, 5, 6, w - 10, 14, '#ff6f96', INKLINE, 3);
      for (let y = 0; y < 2; y++)
        for (let x = 0; x < 10; x++) {
          c.fillStyle = (x + y) % 2 ? '#ffffff' : INKLINE;
          c.fillRect(9 + x * 4, 9 + y * 4, 4, 4);
        }
      cloudArt(c, 11, h - 8, 7);
      cloudArt(c, w - 11, h - 8, 7);
    },
    cl_pile(c, w, h) {
      const spots = [
        [24, 46], [38, 48], [52, 48], [66, 46], [30, 38], [45, 40], [60, 38], [38, 30], [53, 30], [46, 22],
      ];
      for (const [x, y] of spots) {
        c.save();
        c.translate(x - 12, y - 12);
        GAME_ART.coin(c, 24, 24);
        c.restore();
      }
    },
    cu_goal(c, w, h) {
      c.fillStyle = '#3196b8';
      c.fillRect(0, 0, w, 12);
      c.fillStyle = '#ffffff';
      c.fillRect(0, 10, w, 3);
      c.fillStyle = INKLINE;
      c.fillRect(0, 13, w, 1);
      for (let i = 0; i < 8; i++) downTri(c, 8 + i * 16, 1, 5, 8, i % 2 ? '#ff7aa8' : '#7ce8e2');
    },
    cu_spark(c, w, h) {
      const cx = w >> 1,
        cy = h >> 1;
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        c.fillStyle = i % 2 ? '#ffffff' : '#9ee8ff';
        c.fillRect(Math.round(cx + Math.cos(a) * 9) - 1, Math.round(cy + Math.sin(a) * 9) - 1, 3, 3);
      }
    },
    k_table(c, w, h) {
      box(c, 2, 4, w - 4, h - 6, '#fff7e6', INKLINE, 4);
      c.fillStyle = '#f2cfa0';
      c.fillRect(4, h - 8, w - 8, 4);
      for (let x = 8; x < w - 8; x += 10) disc(c, x + 3, 10, 4, 3, '#ff9ab8');
    },
    k_fork(c) {
      c.fillStyle = INKLINE;
      c.fillRect(5, 1, 6, 14);
      c.fillStyle = '#eef4ff';
      c.fillRect(6, 2, 1, 4);
      c.fillRect(8, 2, 1, 4);
      c.fillRect(10, 2, 1, 4);
      c.fillRect(6, 6, 4, 2);
      c.fillRect(7, 8, 2, 6);
    },
    c_bits(c, w, h, f) {
      const cx = w >> 1,
        cy = h >> 1,
        d = 7 + f * 7;
      for (let i = 0; i < 6; i++) {
        const a = i * 1.05 + 0.3,
          x = Math.round(cx + Math.cos(a) * d),
          y = Math.round(cy + Math.sin(a) * d),
          r = Math.max(1.5, 4 - f * 0.8);
        disc(c, x, y, r + 1, r + 1, INKLINE);
        disc(c, x, y, r, r, i % 2 ? '#b8946a' : '#8d6e4e');
      }
    },
    g_face0(c, w, h) {
      const cx = w >> 1,
        cy = h >> 1;
      disc(c, cx, cy, 10, 10, INKLINE);
      disc(c, cx, cy, 9, 9, '#ffe066');
      disc(c, cx - 2, cy - 3, 4, 2, '#fff7c2');
      c.fillStyle = INKLINE;
      c.fillRect(cx - 4, cy - 2, 2, 1);
      c.fillRect(cx - 5, cy - 1, 1, 1);
      c.fillRect(cx + 2, cy - 2, 2, 1);
      c.fillRect(cx + 4, cy - 1, 1, 1);
      c.fillRect(cx - 3, cy + 2, 6, 2);
      c.fillStyle = '#ff7d9a';
      c.fillRect(cx - 6, cy + 1, 2, 1);
      c.fillRect(cx + 4, cy + 1, 2, 1);
    },
    g_face1(c, w, h) {
      const cx = w >> 1,
        cy = h >> 1;
      disc(c, cx, cy, 10, 10, INKLINE);
      disc(c, cx, cy, 9, 9, '#cfe4ff');
      c.fillStyle = INKLINE;
      c.fillRect(cx - 4, cy - 2, 2, 2);
      c.fillRect(cx + 2, cy - 2, 2, 2);
      c.fillRect(cx - 2, cy + 3, 4, 1);
      c.fillRect(cx - 3, cy + 4, 1, 1);
      c.fillRect(cx + 2, cy + 4, 1, 1);
      c.fillStyle = '#7fc8f8';
      c.fillRect(cx + 5, cy, 2, 3);
    },
    /* My Lab 160 x 128 rooms, notebook and props */
    l_bg0(c, w, h) {
      bands(c, w, 0, Math.round(h * 0.68), ['#d9f2f8', '#c3e7f2'], 6);
      c.fillStyle = '#89b8c8';
      c.fillRect(0, Math.round(h * 0.68) - 3, w, 3);
      bands(c, w, Math.round(h * 0.68), h, ['#f2dfc0', '#e3cba3'], 4);
      box(c, 8, 24, 34, 24, '#e9cfa4', '#8a5e3b', 2);
      c.fillStyle = '#fff8e6';
      c.fillRect(13, 28, 10, 8);
      c.fillRect(26, 30, 11, 11);
      c.fillStyle = '#e8456b';
      c.fillRect(17, 28, 2, 2);
      c.fillRect(31, 30, 2, 2);
      box(c, w - 44, 26, 36, 6, '#c9965b', '#7a4e28', 1);
      ['#3a8fe0', '#3dae5b', '#f2b632', '#ee6fb6'].forEach((col, i) => {
        c.fillStyle = col;
        c.fillRect(w - 40 + i * 7, 15 + (i % 2) * 2, 5, 11 - (i % 2) * 2);
      });
    },
    l_bg2(c, w, h) {
      bands(c, w, 0, h, ['#e7d2b0', '#d6b98e', '#c29f72', '#ab865a'], 7);
      c.fillStyle = 'rgba(255,248,225,.28)';
      for (let y = 26; y < h; y += 22) c.fillRect(0, y, w, 2);
      box(c, 8, 24, 26, 20, '#f6ebd4', '#7a5432', 2);
      stamp(c, 'spiral', 16, 29, 1, { n: '#9a6b3e' });
    },
    l_bg3(c, w, h) {
      c.fillStyle = '#dff4f6';
      c.fillRect(0, 0, w, h);
      c.fillStyle = '#c4e4ea';
      for (let x = 0; x < w; x += 16) c.fillRect(x, 0, 1, h);
      for (let y = 0; y < h; y += 16) c.fillRect(0, y, w, 1);
      c.fillStyle = '#89b4c4';
      c.fillRect(0, 94, w, 4);
      bands(c, w, 98, h, ['#b9d4de', '#9fbec9'], 3);
    },
    l_bg4(c, w, h) {
      bands(c, w, 0, 88, ['#ffe9f2', '#ffd8e8'], 5);
      c.fillStyle = '#ffffff';
      c.fillRect(0, 86, w, 3);
      bands(c, w, 89, h, ['#f5e2c4', '#e5cca6'], 4);
      for (let i = 0; i < 10; i++) downTri(c, 8 + i * 16, 21, 5, 7, ['#ffd24a', '#7fd8f2', '#ff8fb8', '#8fe08a'][i % 4]);
    },
    l_notes(c, w, h) {
      c.fillStyle = '#336463';
      c.fillRect(0, 0, w, h);
      box(c, 5, 4, w - 10, h - 8, '#fffcf0', INKLINE, 3);
      c.fillStyle = 'rgba(92,158,214,.26)';
      for (let y = 22; y < h - 10; y += 12) c.fillRect(16, y, w - 26, 1);
      c.fillStyle = '#f29ab8';
      c.fillRect(22, 6, 1, h - 12);
      for (let y = 12; y < h - 12; y += 14) {
        c.fillStyle = '#8a99ad';
        c.fillRect(2, y, 7, 3);
        c.fillStyle = INKLINE;
        c.fillRect(8, y, 2, 3);
      }
    },
    l_note: (c, w, h) => GAME_ART.l_notes(c, w, h),
    l_basket(c, w, h) {
      const cx = w >> 1;
      c.fillStyle = INKLINE;
      c.fillRect(cx - 8, 2, 16, 8);
      c.fillStyle = '#d99b52';
      c.fillRect(cx - 7, 3, 14, 7);
      c.clearRect(cx - 5, 5, 10, 6);
      disc(c, cx - 4, 10, 3.5, 4, '#fff8e2');
      disc(c, cx + 4, 10, 3.5, 4, '#ffe2ec');
      box(c, 4, 10, w - 8, 12, '#d99b52', INKLINE, 3);
      c.fillStyle = '#f2be78';
      c.fillRect(5, 11, w - 10, 2);
      c.fillStyle = '#a86e2e';
      for (let x = 7; x < w - 7; x += 4) c.fillRect(x, 14, 2, 6);
    },
    l_pc(c) {
      box(c, 1, 1, 14, 10, '#3a8fe0', INKLINE, 2);
      c.fillStyle = '#bfeaff';
      c.fillRect(3, 3, 10, 6);
      c.fillStyle = '#ffffff';
      c.fillRect(4, 4, 4, 1);
      c.fillStyle = INKLINE;
      c.fillRect(6, 11, 4, 2);
      c.fillRect(3, 13, 10, 2);
    },
    l_popper(c, w, h, f) {
      for (let i = 0; i < 18; i++) {
        c.fillStyle = i % 4 < 2 ? '#ff6f96' : '#ffd23f';
        c.fillRect(10 + i, h - 12 - i, Math.min(16, 3 + Math.floor(i * 0.7)), 2);
      }
      const cols = ['#ff6f96', '#38d6c8', '#ffd23f', '#7cb8ff', '#8fe068'],
        reach = f % 2 ? 1.25 : 0.9;
      for (let i = 0; i < 10; i++) {
        const a = -0.25 - (i / 10) * 1.25,
          r = (16 + (i % 3) * 7) * reach,
          px = Math.round(28 + Math.cos(a) * r),
          py = Math.round(34 + Math.sin(a) * r);
        c.fillStyle = cols[i % cols.length];
        c.fillRect(px, py, 3, 2);
        c.fillRect(px + (i % 2 ? 1 : -1), py + 2, 2, 1);
      }
    },
    lab_potion(c, w, h, f, pal = 0) {
      const col = ['#ff6f96', '#39c6c0', '#ffd23f', '#9b6ef3', '#5cc86c'][(pal + f) % 5],
        cx = w >> 1;
      box(c, cx - 3, 2, 6, 4, '#d9a866', INKLINE, 1);
      c.fillStyle = INKLINE;
      c.fillRect(cx - 2, 6, 4, 4);
      disc(c, cx, 16, 7, 6.5, INKLINE);
      disc(c, cx, 16, 6, 5.5, '#dff6ff');
      disc(c, cx, 17, 5, 4, col);
      c.fillStyle = '#ffffff';
      c.fillRect(cx - 3, 13, 2, 2);
    },
    lab_mat(c, w, h, f, pal = 0) {
      const kind = (pal + f) % 6,
        cx = w >> 1,
        cy = h >> 1;
      if (kind === 0) {
        box(c, 5, 10, 22, 12, '#c98a4b', INKLINE, 2);
        c.fillStyle = '#e4af73';
        c.fillRect(7, 12, 18, 3);
      } else if (kind === 1) {
        box(c, 6, 8, 20, 16, '#ff8fb8', INKLINE, 4);
        disc(c, 10, 16, 3, 6, '#ffd2e4');
      } else if (kind === 2) {
        tri(c, cx, cy + 8, 8, 16, INKLINE);
        tri(c, cx, cy + 7, 7, 14, '#6ad8f6');
        tri(c, cx - 2, cy + 6, 3, 11, '#ffffff');
      } else if (kind === 3) {
        cog(c, cx, cy, 7, 0.2, '#f2c24a');
      } else if (kind === 4) {
        disc(c, cx, cy + 2, 8, 7, INKLINE);
        disc(c, cx, cy + 2, 7, 6, '#df7a52');
        box(c, cx - 5, cy - 6, 10, 4, '#df7a52', INKLINE, 1);
      } else {
        disc(c, cx, cy + 1, 8, 7, INKLINE);
        disc(c, cx, cy + 1, 7, 6, '#ffe6f2');
        disc(c, cx, cy + 2, 3, 3, '#ffffff');
      }
    },
  };
  // The snacks are eaten in three bites; a drink keeps its cup.
  const SNACK_ICON = { peach: 'sn_peach', jelly: 'sn_jelly', s_donut: 'sn_donut', s_pudding: 'sn_pudding', s_cake: 'sn_cake', s_softserve: 'sn_softserve', s_love: 'sn_love',
    s_popcorn: 'sn_popcorn', s_pancake: 'sn_pancake', s_tea: 'sn_tea', s_cotton: 'sn_cotton', s_soda: 'sn_soda', s_randomjelly: 'sn_random',
    f_sandwich: 'sn_sandwich', f_ramen: 'sn_ramen', f_spaghetti: 'sn_spaghetti', f_curry: 'sn_curry', f_sushi: 'sn_sushi', f_burger: 'sn_burger' }; // prettier-ignore
  for (const [role, name] of Object.entries(SNACK_ICON))
    GAME_ART[role] = (c, w, h, f) => {
      fitIcon(c, name, 0, 0, w, h);
      if (!f || role === 's_tea' || role === 's_soda') return;
      c.globalCompositeOperation = 'destination-out';
      disc(c, w - 8, 8, 7, 7, '#000');
      if (f > 1) {
        disc(c, w - 5, 8, 12, 11, '#000');
        disc(c, w - 3, h - 9, 9, 9, '#000');
      }
      c.globalCompositeOperation = 'source-over';
    };
  // A triangle hanging point down (bunting).
  function downTri(c, x, y, halfW, height, col) {
    c.fillStyle = col;
    for (let i = 0; i < height; i++) {
      const hw = Math.round((halfW * (height - i)) / height);
      c.fillRect(x - hw, y + i, hw * 2 + 1, 1);
    }
  }
  // A wooden shelf across the screen, its top edge at the given row.
  function plank(c, w, y) {
    c.fillStyle = '#e2b877';
    c.fillRect(0, y, w, 4);
    c.fillStyle = '#f0cf98';
    c.fillRect(0, y, w, 1);
    c.fillStyle = '#b9783a';
    c.fillRect(0, y + 4, w, 2);
    for (const x of [14, w - 18]) {
      c.fillRect(x, y + 6, 3, 6);
      c.fillRect(x - 2, y + 6, 7, 2);
    }
  }
  // A curling stone seen from above: a grey rim, a coloured top, a handle.
  function stone(c, w, h, col) {
    disc(c, w / 2, h / 2 + 1, 10, 9, 'rgba(28,42,74,.25)');
    disc(c, w / 2, h / 2, 10, 9, '#8a93a3');
    disc(c, w / 2, h / 2 - 1, 9, 8, '#c3cad6');
    disc(c, w / 2, h / 2 - 1, 6, 5, col);
    c.fillStyle = dark(col, 0.35);
    c.fillRect(w / 2 - 1, h / 2 - 5, 2, 6);
    c.fillRect(w / 2 - 1, h / 2 - 5, 5, 2);
  }
  // Helpers in guide graphics. The device has its own cast for these jobs; here it is one small robot of this
  // site's own design (a round head with a dark visor and two lit eyes, an aerial, stubby arms), dressed for
  // each job: a cook, a diver, a photographer, a player on stage, a baker, a flier, a fruit picker, a sweeper,
  // an egg hunter, a researcher, a courier. Drawn on a 32 x 32 grid and shown larger where the part is larger.
  const BOT = { navy: '#1c2a4a', shell: '#f4f7fb', shade: '#cfd8e6', glow: '#5fe6f0' };
  const OUTFITS = {
    plain: { acc: '#3a8fe0' },
    chef: {
      acc: '#e8456b',
      hat(c, y) {
        for (const [x, r] of [[11, 3], [16, 4], [21, 3]]) disc(c, x, y + 2, r + 1, r + 1, BOT.navy); // prettier-ignore
        for (const [x, r] of [[11, 3], [16, 4], [21, 3]]) disc(c, x, y + 2, r, r, '#ffffff'); // prettier-ignore
        c.fillStyle = '#ffffff';
        c.fillRect(10, y + 3, 13, 3);
        c.fillStyle = BOT.shade;
        c.fillRect(10, y + 5, 13, 1);
      },
      over(c, y) {
        c.fillStyle = '#e8456b';
        c.fillRect(11, y + 17, 10, 2);
        c.fillRect(15, y + 19, 2, 2);
      },
    },
    diver: {
      acc: '#39c6c0',
      feet: '#39c6c0',
      under(c, y) {
        disc(c, 16, y + 11, 13, 11, 'rgba(120,200,255,.55)');
      },
      over(c, y) {
        c.fillStyle = '#ffffff';
        c.fillRect(6, y + 4, 3, 1);
        c.fillRect(5, y + 5, 1, 3);
        c.fillStyle = '#f2c200';
        c.fillRect(27, y + 2, 2, 10);
        c.fillRect(25, y + 2, 3, 2);
      },
    },
    camera: {
      acc: '#ee6fb6',
      hold: true,
      hat(c, y) {
        disc(c, 15, y + 5, 9, 2, '#3a3a6a');
        disc(c, 14, y + 4, 7, 2, '#4a4a84');
        c.fillStyle = '#3a3a6a';
        c.fillRect(19, y + 1, 2, 2);
      },
      over(c, y, f, pose) {
        box(c, 10, y + 19, 12, 8, '#5a6478', BOT.navy, 2);
        disc(c, 16, y + 23, 2, 2, '#bfe4ff');
        c.fillStyle = '#e8456b';
        c.fillRect(19, y + 20, 2, 1);
        if (pose === 'look' && f % 2) stamp(c, 'star', 22, y + 12, 1);
      },
    },
    maestro: {
      acc: '#b79af2',
      over(c, y, f, pose) {
        c.fillStyle = '#e8456b';
        c.fillRect(12, y + 17, 3, 3);
        c.fillRect(17, y + 17, 3, 3);
        c.fillRect(15, y + 18, 2, 1);
        if (pose === 'play' || pose === 'cheer') {
          c.fillStyle = '#fff6c4';
          for (let i = 0; i < 6; i++) c.fillRect(26 + (i >> 1), y + 12 - i, 1, 1);
          stamp(c, 'note', f % 2 ? 1 : 24, y + (f % 2 ? 6 : 1), 1);
        }
      },
    },
    baker: {
      acc: '#ee6fb6',
      hat(c, y) {
        disc(c, 16, y + 3, 7, 3, BOT.navy);
        disc(c, 16, y + 3, 6, 2, '#ffffff');
        c.fillStyle = '#ffffff';
        c.fillRect(9, y + 4, 14, 2);
        c.fillStyle = '#ff9ac0';
        c.fillRect(9, y + 5, 14, 1);
      },
      over(c, y) {
        c.fillStyle = '#ffb1dc';
        c.fillRect(11, y + 20, 10, 7);
        c.fillStyle = '#ffffff';
        c.fillRect(14, y + 23, 4, 3);
      },
    },
    sky: {
      acc: '#f08a38',
      over(c, y, f) {
        c.fillStyle = '#b9783a';
        c.fillRect(7, y + 8, 18, 1);
        c.fillStyle = '#f08a38';
        c.fillRect(10, y + 9, 5, 1);
        c.fillRect(17, y + 9, 5, 1);
        c.fillStyle = '#e8456b';
        c.fillRect(10, y + 17, 12, 2);
        c.fillRect(5, y + 17 + (f % 2), 5, 2);
        c.fillRect(2, y + 19 - (f % 2), 4, 2);
      },
    },
    picker: {
      acc: '#3dae5b',
      hat(c, y) {
        disc(c, 16, y + 6, 12, 2, '#d9a93a');
        disc(c, 16, y + 5, 12, 1, '#f2c85a');
        disc(c, 16, y + 3, 6, 3, '#f7d97a');
        c.fillStyle = '#e8456b';
        c.fillRect(10, y + 4, 12, 1);
      },
      over(c, y) {
        box(c, 21, y + 21, 9, 7, '#c98a3f', '#7a4a2b', 2);
        c.fillStyle = '#7a4a2b';
        c.fillRect(23, y + 19, 5, 1);
        c.fillStyle = '#e8456b';
        c.fillRect(23, y + 20, 2, 2);
        c.fillStyle = '#f08a38';
        c.fillRect(26, y + 20, 2, 2);
      },
    },
    sweeper: {
      acc: '#ff8ac0',
      over(c, y, f) {
        c.fillStyle = '#ff8ac0';
        c.fillRect(7, y + 6, 18, 2);
        c.fillRect(24, y + 4, 3, 3);
        c.fillStyle = '#b9783a';
        c.fillRect(28, y + 11, 1, 15);
        c.fillStyle = '#f2c85a';
        c.fillRect(26 + (f % 2), 26, 5, 4);
        c.fillStyle = '#d9a93a';
        c.fillRect(26 + (f % 2), 26, 5, 1);
      },
    },
    hunter: {
      acc: '#3dae5b',
      hat(c, y) {
        disc(c, 16, y + 6, 11, 2, '#b89858');
        disc(c, 16, y + 5, 11, 1, '#c9a86a');
        disc(c, 16, y + 3, 6, 3, '#d9bb80');
        c.fillStyle = '#7a4a2b';
        c.fillRect(10, y + 4, 12, 1);
      },
      over(c, y) {
        c.fillStyle = '#b9783a';
        c.fillRect(28, y + 10, 1, 16);
        disc(c, 28, y + 6, 4, 4, '#b9783a');
        disc(c, 28, y + 6, 3, 3, 'rgba(255,255,255,.75)');
      },
    },
    researcher: {
      acc: '#3a8fe0',
      body: '#ffffff',
      over(c, y) {
        c.fillStyle = BOT.shade;
        c.fillRect(15, y + 19, 2, 8);
        c.fillRect(12, y + 19, 3, 1);
        c.fillRect(17, y + 19, 3, 1);
        c.fillRect(18, y + 23, 3, 1);
        box(c, 22, y + 20, 7, 8, '#f2c85a', BOT.navy, 1);
        c.fillStyle = '#ffffff';
        c.fillRect(24, y + 22, 3, 1);
        c.fillRect(24, y + 24, 3, 1);
      },
    },
    pilot: {
      acc: '#63d5dd',
      body: '#edf5ff',
      under(c, y) {
        box(c, 3, y + 16, 7, 10, '#7899bb', BOT.navy, 2);
      },
      hat(c, y) {
        disc(c, 16, y + 6, 9, 4, '#78a6c8');
        disc(c, 16, y + 5, 8, 3, '#ebfbff');
      },
      over(c, y) {
        c.fillStyle = '#63d5dd';
        c.fillRect(8, y + 14, 16, 2);
        c.fillStyle = '#6686a2';
        c.fillRect(13, y + 22, 6, 3);
        c.fillStyle = '#ffe695';
        c.fillRect(14, y + 23, 2, 1);
      },
    },
    courier: {
      acc: '#e8456b',
      hat(c, y) {
        disc(c, 16, y + 4, 8, 2, BOT.navy);
        disc(c, 16, y + 4, 7, 1, '#e8456b');
        c.fillStyle = '#e8456b';
        c.fillRect(9, y + 4, 14, 2);
        c.fillRect(21, y + 6, 6, 1);
      },
      under(c, y) {
        disc(c, 5, y + 21, 4, 6, BOT.navy);
        disc(c, 5, y + 21, 3, 5, '#fff6d6');
        c.fillStyle = '#e8456b';
        c.fillRect(2, y + 16, 7, 5);
      },
    },
  };
  function helperBot(c, outfit, pose, f) {
    const O = OUTFITS[outfit] || OUTFITS.plain,
      cheer = pose === 'cheer',
      y = cheer ? -2 : pose === 'step' || pose === 'play' ? f % 2 : 0,
      armUp = (side) => cheer || (pose === 'look' && side > 0) || (pose === 'play' && (f % 2 ? side > 0 : side < 0)) || (pose === 'step' && O.hold);
    disc(c, 16, 30, cheer ? 7 : 9, 1, 'rgba(28,42,74,.22)');
    if (O.under) O.under(c, y, f, pose);
    c.fillStyle = O.feet || BOT.navy;
    c.fillRect(10 - (pose === 'step' && f % 2 ? 1 : 0), 27 + y, 5, 3);
    c.fillRect(17 + (pose === 'step' && f % 2 ? 0 : 1), 27 + y, 5, 3);
    for (const side of [-1, 1]) {
      const ax = side < 0 ? 6 : 23,
        ay = (armUp(side) ? 13 : 19) + y;
      c.fillStyle = BOT.navy;
      c.fillRect(ax, ay, 3, 7);
      c.fillStyle = BOT.shell;
      c.fillRect(ax + 1, ay + 1, 1, 5);
    }
    box(c, 9, 18 + y, 14, 10, O.body || '#e6ecf4', BOT.navy, 3);
    c.fillStyle = O.acc;
    c.fillRect(15, 21 + y, 2, 2);
    // the head: ears, shell, visor, eyes
    c.fillStyle = BOT.navy;
    c.fillRect(5, 9 + y, 2, 5);
    c.fillRect(25, 9 + y, 2, 5);
    box(c, 7, 5 + y, 18, 13, BOT.shell, BOT.navy, 4);
    c.fillStyle = BOT.shade;
    c.fillRect(9, 16 + y, 14, 1);
    c.fillStyle = BOT.navy;
    c.fillRect(10, 9 + y, 12, 6);
    c.fillRect(9, 10 + y, 14, 4);
    c.fillStyle = BOT.glow;
    for (const ex of [11, 18]) {
      if (pose === 'blink') c.fillRect(ex, 12 + y, 3, 1);
      else if (pose === 'oops') c.fillRect(ex, 11 + y, 3, 1);
      else if (cheer) {
        c.fillRect(ex, 12 + y, 1, 1);
        c.fillRect(ex + 1, 11 + y, 1, 1);
        c.fillRect(ex + 2, 12 + y, 1, 1);
      } else c.fillRect(ex, 10 + y, 3, 3);
    }
    if (O.hat) O.hat(c, y, f, pose);
    else {
      c.fillStyle = BOT.navy;
      c.fillRect(15, 2 + y, 2, 3);
      disc(c, 16, 2 + y, 2, 2, BOT.navy);
      disc(c, 16, 2 + y, 1, 1, O.acc);
    }
    if (O.over) O.over(c, y, f, pose);
    if (pose === 'oops') {
      c.fillStyle = '#7fd0ff';
      c.fillRect(27, 4 + y, 2, 2);
      c.fillRect(27, 6 + y, 2, 1);
    }
    if (cheer) stamp(c, 'star', 26, 1, 1);
  }
  // Which outfit and which pose each frame of a helper part shows.
  const STEP = ['step', 'step', 'step', 'step', 'step', 'step', 'step', 'step', 'step', 'step'];
  const HELPERS = {
    k_chef: ['chef', ['idle', 'look', 'look', 'oops', 'blink']],
    f_diver: ['diver', ['idle', 'blink', 'look', 'oops', 'cheer', 'idle']],
    ph_cam: ['camera', ['idle', 'look', 'blink', 'oops']],
    co_shiro: ['maestro', ['idle', 'play', 'play', 'play', 'idle', 'idle', 'blink']],
    do_chef: ['baker', ['idle', 'cheer']],
    cl_monk: ['sky', ['idle', 'cheer', 'blink', 'idle', 'oops']],
    fr_shiro: ['picker', ['idle', 'step', 'idle', 'cheer']],
    d_shiro: ['sweeper', ['idle']],
    jumpPilot: ['pilot', ['idle', 'cheer', 'oops', 'idle', 'blink']],
    v_hero: ['courier', ['idle', 'cheer', 'oops', 'idle', 'blink']],
    s_shiro: ['plain', STEP],
    shiro: ['plain', STEP],
    cleaner: ['sweeper', STEP],
    cleanersm: ['sweeper', ['step', 'step', 'step', 'cheer']],
    hunter: ['hunter', STEP],
    chef: ['chef', ['step', 'look', 'step']],
    chefsm: ['chef', STEP],
    l_shiro: ['researcher', STEP],
    l_shirobig: ['researcher', ['idle', 'blink', 'look', 'cheer', 'idle', 'oops', 'idle', 'look', 'cheer']],
    l_coat: ['researcher', STEP],
    l_coatbig: ['researcher', ['idle', 'look']],
  };
  function paintHelper(c, role, w, h, f) {
    const [outfit, poses] = HELPERS[role],
      k = Math.min(w, h) >= 64 ? 2 : Math.min(w, h) >= 48 ? 1.5 : 1,
      t = mk(32, 32);
    helperBot(t.c, outfit, poses[f % poses.length], f);
    c.imageSmoothingEnabled = false;
    c.drawImage(t.cv, Math.round((w - 32 * k) / 2), Math.round((h - 32 * k) / 2), 32 * k, 32 * k);
  }
  // Original toy illustrations. The shop fits these silhouettes into one list row. The
  // field draws the same picture at its native size, with the bottom on the toy's ground point.
  const toyPictures = {
    toy_ball: ['....kkkk....', '..kkrRyykk..', '.krRRRyyyYk.', '.kRRwwyyyYk.', 'krrRwwyyyYYk', 'krrRRyyyyYYk',
      'krrrRRyyYYYk', 'kbbbrRRYYYck', '.kbbbcCCcCk.', '.kbbbCCCCck.', '..kkbCCckk..', '....kkkk....'],
    toy_balloon: ['.....kkk.......', '....krRrk..kk..', '.kk.kRwrk.kyYk.', 'kbBkkrRrkkywYyk',
      'kBwbkkrk.kyYYyk', 'kbBBk.r..kyYyk.', '.kbbk.n...kyk..', '..kk..n....y...', '...b..n...n....',
      '....n.n..n.....', '.....nn.n......', '......nn.......', '......n........', '....nNNn.......'],
    toy_parasol: ['........n........', '.......nnn.......', '.....krrwwkk.....', '...krRRRwwwwkk...',
      '..krRRRwwwwwwRk..', '.krRRRwwwwwwwRRk.', 'krrRRwWWWWwwwRRrk', '.krk.kWWk.krrk...',
      '........n........', '........N........', '........N........', '........N........', '.......nNn.......'],
    toy_bear: ['..nn.....nn..', '.nNNn...nNNn.', '.nONnnnnnONn.', '..nNOOOOONn..', '..nOOkOkOOn..',
      '...nOOYOOn...', '...nOYNYYn...', '.nnNOnnnONnn.', 'nNONOOOOONONn',
      '.nnNOOOOONnn.', '...nNOOONn...', '..nNNnnnNNn..', '.nNOOn.nOONn.', '..nnn...nnn..'],
    toy_horse: ['..........n..n...', '.........nNnnNn..', '........nNOOOkNn.', '.......nNNOOOONNn',
      '..N...nNOONnNNnn.', '.nNNnnNNONNn.....', 'nNnNOOOOONn......', '..nNrrRRONn......', '...nNNnnNn.......',
      '...nNn..nNn......', '..nNn....nNn.....', '.nnn......nnn....', 'nONnn....nnNOn...', '.nNNOOOOONNNn....', '...nnnnnnnn......'],
    toy_tramp: ['...kkkkkkkkkk....', '.kkcCCCCCCCCckk..', 'kcCCkkkkkkkkCCck.', 'kCkkBBBBBBBBkkCk.',
      'kCkbBBBBBBBBbkCk.', '.kcCkkkkkkkkCck..', '..kkccCCCCcckk...', '...bkkkkkkkkb....',
      '...k.b....b.k....', '..kk.k....k.kk...', '.....k....k......'],
    toy_piano: ['.kkkkkkkkkkk..', '.kBBBBBBBBBk..', '.kbBBBBBBBbk..', '.kbbYbYbYbbk..',
      '.kbbbbbbbbbk..', 'kWWkWkWkWWkWk.', 'kwwkwkwkwwkwk.', 'kwwwwwwwwwwwk.', '.kkkkkkkkkkk..',
      '..bk......bk..', '..kk......kk..'],
    toy_pool: ['....kkkkkkkkk.....', '..kkCWWWCWWWckk...', '.kCWBbbBBBBbWCck..', 'kCwBbbCCbbwbBwWCk.',
      'kCWbbbBbbbBbBbWCk.', 'kcCWBbbCCCCbbWCck.', '.kcCCWWCWWWCWCck..', '.kbccCCCCCCCccbk..',
      '..kkbcccccccbkk...', '....kkkkkkkkk.....'],
    toy_house: ['........kk.......', '.......krrk......', '.....krrRRrkk.kk.', '....krRRRRRRrknk.',
      '..krrRRRRRRRRrrk.', '.krrRRRRRRRRRRrrk', 'krrrrrrrrrrrrrrrk', '..nYYwwYYYYYYYnn.',
      '..nYkbbkYYnnnNYn.', '..nYkBBkYnOONnYn.', '..nYYwwYYnOONnYn.', '..nYYYYYYnONknYn.',
      '..nnnnnnNnNNNnnn.', '.nNNNNNNNNNNNNNn.'],
    toy_ring: ['....kkkkkk....', '..kkyYYyrrkk..', '.kyYYkkkrrRrk.', 'kyYYk....krRrk', 'kYyk......kWWk',
      'kWWk......kbbk', 'kWWbk....kbBBk', '.kbbBkkkkBBBk.', '..kkbbBBBbkk..', '....kkkkkk....'],
    toy_tree: ['.....ggg.....', '...ggGGGgg...', '..gGGGgGGGg..', '.gGGGGGGGggg.', 'gGGgGGGGgGGGg',
      '.gGGGGgGGGGg.', '..ggggngggg..', '.....nNn.....', '.....nNn.....', '....nNNNn....'],
    toy_bath: ['...........nn..', '..........n..n.', '..........n....', '.kkkkkkkkkkkkk.', 'kWWWWCCCbCCwwwk',
      '.kwwWWWWWWwwwk.', '.kWWWWWWWWwwwk.', '..kWWWWWWWWWk..', '...kkkkkkkkk...', '...nn.....nn...'],
  };
  const toyInk = { k: '#3c455e', n: '#765540', N: '#a87951', O: '#dbae78', Y: '#ffdb8e', b: '#6389b1', B: '#a0c8df' };
  function paintToy(c, role, w, h) {
    const rows = toyPictures[role], width = Math.max(...rows.map(row => row.length));
    const scale = Math.max(1, Math.min(3, Math.floor((w - 2) / width), Math.floor((h - 8) / rows.length)));
    stampRows(c, rows, Math.floor((w - width * scale) / 2), h - 8 - rows.length * scale, scale, toyInk);
  }
  // One frame of a part that no pack supplies. The role's name picks the picture.
  function paintLite(c, role, w, h, f, n, pal) {
    if (HELPERS[role]) return paintHelper(c, role, w, h, f); // the helpers come first: several older rules below would also match their names
    if (GAME_ART[role]) return GAME_ART[role](c, w, h, f, pal); // then the pieces painted one by one, which take the place of older, plainer rules
    const wb = /^walkblock@(\w+)$/.exec(role);
    if (wb) return walkBlock(c, w, h, wb[1]);
    const mid = (name, remap) => fitIcon(c, name, 0, 0, w, h, remap);
    if (/^(box|tag|g_box|g_panel)/.test(role) || role === 'pill' || role === 'boxhdr') {
      box(c, 0, 0, w, h, f ? '#e3e6f2' : '#ffffff');
      if (role === 'boxhdr') {
        c.fillStyle = '#1c2a8a';
        c.fillRect(3, 2, w - 6, 12);
      }
      return;
    }
    if (role === 'sel') return box(c, 0, 0, w, h, 'rgba(255,255,255,0)', '#f2c200', 6);
    if (role === 'menubg' || role === 'menubg2' || role === 'resultbg' || role === 'resultbg0') {
      c.fillStyle = role.startsWith('resultbg') ? '#8f86f2' : '#22b8ee';
      c.fillRect(0, 0, w, h);
      c.fillStyle = 'rgba(255,255,255,.14)';
      for (let i = -h; i < w; i += 12) for (let k = 0; k < h; k++) c.fillRect(i + k, k, 5, 1);
      if (role === 'menubg2') {
        c.fillStyle = '#12127a';
        c.fillRect(0, 0, w, 40);
      }
      return;
    }
    if (role === 'labframe') {
      c.fillStyle = '#22b8ee';
      c.fillRect(0, 0, w, h);
      c.fillStyle = '#12127a';
      c.fillRect(0, 0, w, 22);
      return box(c, 4, 26, w - 8, h - 30);
    }
    if (role === 'meter') {
      // The Happy bar as the device's status screen shows it (Bandai's manual, p. 18): twenty parts in a teal bar,
      // running from teal through green and yellow to orange, the unlit ones dark.
      const lit = ['#3fb6e0', '#3fc8c4', '#57cf8f', '#a4d84c', '#f0e03c', '#f5ae45'];
      c.fillStyle = '#1c2a6a';
      c.fillRect(4, 1, w - 8, 22);
      c.fillRect(3, 2, w - 6, 20);
      c.fillRect(2, 3, w - 4, 18);
      c.fillStyle = '#62c5d0';
      c.fillRect(4, 2, w - 8, 20);
      c.fillRect(3, 3, w - 6, 18);
      for (let i = 0; i < 20; i++) {
        const x = Math.round(9 + i * 5.55),
          col = lit[Math.min(lit.length - 1, Math.floor((i * lit.length) / 20))];
        c.fillStyle = i < f ? col : '#587f88';
        c.fillRect(x, 5, 4, 14);
        c.fillStyle = i < f ? mix(col, '#ffffff', 0.55) : '#6c939b';
        c.fillRect(x, 5, 4, 2);
      }
      return;
    }
    if (role === 'arrows') return fitIcon(c, 'up', 0, 0, w, h, { k: '#f2b632' }) || rot(c, w, h, [0, 2, 3, 1][f]);
    if (role === 'tri' || role === 'g_up') return fitIcon(c, 'up', 0, 0, w, h, { k: '#ee4f9a' }) || (role === 'tri' ? rot(c, w, h, 2) : 0);
    if (role === 'g_arrow') return fitIcon(c, 'arrow', 0, 0, w, h, { k: '#ee4f9a' });
    if (role === 'buttons')
      return (
        disc(c, w / 2, h / 2, w / 2 - 2, h / 2 - 2, '#ee4f9a') ||
        fitIcon(c, ['arrow', 'dot', 'spiral', 'arrow', 'cross', 'dot'][f], 0, 0, w, h, { k: '#fff', n: '#fff', r: '#fff' }, 8)
      );
    if (role === 'lock' || role === 'cross' || role === 'coin') return mid(role);
    if (role === 'gcoin') return mid('coin');
    if (role === 'gbag') return mid('bag');
    if (role === 'new' || role === 'sale') {
      c.fillStyle = role === 'new' ? '#f2c200' : '#e8456b';
      return c.fillRect(0, 1, w, h - 2);
    }
    if (/^stars|^spacebg|^nightsky/.test(role)) return stars(c, w, h, role.length * 31 + 5, role === 'nightsky' ? '#3a2f9a' : '#141a52');
    const pm = /^p([0-8])@(\w+)$/.exec(role);
    if (pm) return planetLive(c, pm[2], Number(pm[1]), Math.floor(w / 2), Math.floor(h / 2), f * 3, { plain: true, sad: f === 4 });
    if (/^p[0-8]$/.test(role)) return globe(c, w / 2, h / 2, w / 2 - 5, '#3aa9f0', '#58d08a', 3 + Number(role[1]) * 7);
    if (role === 'psad') return globe(c, w / 2, h / 2, w / 2 - 5, '#9aa7b8', '#b7c2a0', 9);
    if (/^t[0-6]$/.test(role))
      return globe(c, w / 2, h / 2, w / 2 - 12, ['#ff9ac8', '#9ad86a', '#ffd24a', '#ffb07a', '#8a90a8', '#6ad2a0', '#b79af2'][Number(role[1])], '#ffffff', 20 + Number(role[1]));
    if (/^ts[0-6]$/.test(role)) return paintScene(c, w, h, ['sky', 'forest', 'tama', 'sky', 'water', 'land', 'sky'][Number(role[2])], 0, 'far');
    if (role === 'tamastar') return mid('star', f ? null : { y: '#c9a227', Y: '#f2d24a' });
    if (role === 'burst' || role === 'speed') {
      c.strokeStyle = 'rgba(255,255,255,.85)';
      c.lineWidth = 2;
      for (let i = 0; i < 14; i++) {
        const a = (i / 14) * 6.283 + f * 0.2,
          r0 = 26 + ((i * 7 + f * 5) % 12);
        c.beginPath();
        c.moveTo(w / 2 + Math.cos(a) * r0, h / 2 + Math.sin(a) * r0);
        c.lineTo(w / 2 + Math.cos(a) * w, h / 2 + Math.sin(a) * w);
        c.stroke();
      }
      return;
    }
    if (role === 'swirl' || role === 'bigswirl' || role === 'ring') {
      c.strokeStyle = '#ffffff';
      c.lineWidth = 3;
      c.beginPath();
      c.arc(w / 2, h / 2, Math.min(w, h) / 2 - 4, f, f + 5);
      return c.stroke();
    }
    if (role === 'flash' || role === 'boom') {
      c.fillStyle = '#fff6a8';
      c.beginPath();
      for (let i = 0; i < 20; i++) {
        const a = (i / 20) * 6.283,
          r0 = (i % 2 ? 0.3 : 0.5) * Math.min(w, h) * (f ? 1 : 0.7);
        c.lineTo(w / 2 + Math.cos(a) * r0, h / 2 + Math.sin(a) * r0);
      }
      return c.fill();
    }
    if (role === 'evobg' || role === 'glow') {
      ['#8fe36a', '#ffe07a', '#ffb1dc', '#ffffff'].forEach((col, i) => disc(c, w / 2, h / 2, (w / 2) * (1 - i * 0.22), (h / 2) * (1 - i * 0.22), col));
      return;
    }
    if (role === 'hearts') {
      c.fillStyle = '#ffb3c0';
      c.fillRect(0, 0, w, h);
      for (let i = 0; i < 9; i++) stamp(c, 'heart', (i * 37) % (w - 14), (i * 53) % (h - 14), 2, { r: '#ff8fa6', R: '#ff9fb4' });
      return;
    }
    if (role === 'fireworks') {
      for (let i = 0; i < 16; i++) {
        c.fillStyle = ['#ffe07a', '#ff9ac8', '#9dd2ff'][i % 3];
        c.fillRect(w / 2 + Math.cos(i * 0.39) * f * 7, h / 2 + Math.sin(i * 0.39) * f * 7, 2, 2);
      }
      return;
    }
    if (role === 'spot' || role === 'g_beam') {
      c.fillStyle = 'rgba(255,246,150,.85)';
      c.beginPath();
      c.moveTo(w * 0.38, 0);
      c.lineTo(w * 0.62, 0);
      c.lineTo(w, h);
      c.lineTo(0, h);
      return c.fill();
    }
    if (role === 'eggbang') {
      if (f < 6) {
        disc(c, w / 2, h / 2 + 2, 20, 25, '#1c2a6a');
        disc(c, w / 2, h / 2 + 2, 18, 23, '#dff3ff');
        c.fillStyle = '#1c2a6a';
        for (let i = 0; i < f * 5; i++) c.fillRect(w / 2 - 10 + ((i * 7) % 22), h / 2 - 6 + ((i * 5) % 9), 2, 1);
      } else disc(c, w / 2, h / 2, 22, 22, '#fff29a');
      return;
    }
    if (role === 'shards') {
      c.fillStyle = '#dff3ff';
      for (let i = 0; i < 12; i++) c.fillRect(w / 2 + Math.cos(i) * (12 + f * 12), h / 2 + Math.sin(i * 1.7) * (12 + f * 12), 4, 3);
      return;
    }
    if (role === 'rocket' || role === 'rocketsm') return rocketArt(c, w, h, f, role === 'rocket' ? 2 : 1);
    if (role === 'flame') return mid('drop', { b: '#f08a38', B: '#ffe07a' });
    if (role === 'poop' || role === 'c_poo') {
      // drawn at the screen's own grain; it settles by a pixel, and a whiff rises on the later frames
      stamp(c, 'm_poop', Math.max(0, (w - 13) >> 1), h - 12 - (f % 2 ? 0 : 1), 1, pal ? { n: '#4a3a52', N: '#6b5a78' } : null);
      if (f > 1 && h >= 16) {
        c.fillStyle = pal ? '#8f86a0' : '#b7c48e';
        for (const [x, y] of f === 2 ? [[3, 1], [4, 0], [10, 2], [11, 1]] : [[4, 1], [3, 0], [11, 2], [10, 1]]) c.fillRect(((w - 13) >> 1) + x, y, 1, 1);
      }
      return;
    }
    if (role === 'poopmd' || role === 'pooplg') return mid('poop');
    if (role === 'tank') {
      box(c, 8, 8, w - 16, h - 16, '#e9f4ff');
      c.fillStyle = '#c98a3f';
      const lv = ((f + 1) / 4) * (h - 24);
      return c.fillRect(11, h - 11 - lv, w - 22, lv);
    }
    if (/^(cleaner|hunter|chef|shiro|cheer|flock|l_shiro|l_coat)/.test(role)) {
      if (role === 'flock') for (let i = 0; i < 3; i++) stamp(c, 'bot', 10 + i * 36, 28 + ((i + f) % 2) * 6, 3);
      else fitIcon(c, 'bot', 0, f % 2, w, h - 1);
      if (/^cleaner/.test(role)) stamp(c, 'broom', 1, h - 14, 2);
      return;
    }
    if (role === 'ufo' || role === 'shiroufo' || role === 'g_ufo' || role === 'g_ufosm') return mid('ufo');
    if (role === 'grim' || role === 'grimsm') return mid('wisp');
    if (role === 'angel' || role === 'angelbig') return mid('wing');
    if (role === 'dust') {
      // a few puffs kicked up along the ground
      for (let i = 0; i < 4; i++) stamp(c, 'cloud', 6 + i * 30, h - 26 - (i % 2) * 8, 3, { w: 'rgba(255,255,255,.85)' });
      return;
    }
    if (role === 'cloud' || role === 'ridecloud') return mid('cloud');
    if (role === 'rain') {
      c.fillStyle = '#9dd2ff';
      for (let i = 0; i < 60; i++) c.fillRect((i * 37 + f * 9) % w, (i * 53 + f * 31) % h, 1, 5);
      return;
    }
    if (role === 'tub' || role === 'glass') return box(c, 14, 30, w - 28, h - 50, 'rgba(160,220,255,.6)', '#3a8fe0', 8);
    if (role === 'sponge') return box(c, 6, 9, 20, 14, '#ffe07a', '#c98a3f', 3);
    if (role === 'brush') return box(c, 2, 5, 28, 7, '#ffe07a', '#c98a3f', 2);
    if (role === 'bubbles') {
      for (let i = 0; i < 8; i++) stamp(c, 'bubble', (i * 41) % (w - 12), (i * 67) % (h - 12), 2);
      return;
    }
    const EMO = { e_sparkle: 'star', e_heart: 'heart', e_heartbig: 'heart', e_note: 'note', e_sun: 'sun', e_q: 'q', e_anger: 'cross', e_sweat: 'drop', e_excl: 'excl', e_exclbig: 'excl',
      e_scribble: 'spiral', e_steam: 'cloud', e_drops: 'drop', e_zzz: 'z', e_bolt: 'bolt', e_skull: 'skull', e_shock: 'star', e_star: 'star', gheart: 'heart', ic_spiral: 'spiral', ic_rice: 'rice',
      ic_sun: 'sun', lab0: 'q', lab1: 'heart', lab2: 'bag', lab3: 'star', lab4: 'card', lab5: 'sun', vitamin: 'shield', germ: 'germ', gift: 'gift', cake: 'cake', santa: 'gift', reindeer: 'bot', sleigh: 'box', shootstar: 'star', warning: 'excl', meteor: 'rock',
      bigmeteor: 'rock', glove: 'glove', g_flag: 'flag', star3: 'star', coin: 'coin', m_bottle: 'bottle', milk: 'bottle', jelly: 'cone', g_cards: 'card',
      l_pc: 'box', l_egg: 'egg', l_basket: 'box',
      v_hero: 'shield', v_chute: 'cloud', v_fluff: 'cloud', v_imp: 'germ', v_cell: 'heart', v_pill: 'coin', v_bubble: 'bubble', k_chef: 'bot', k_fork: 'up', k_cloche: 'cup', d_shiro: 'bot',
      d_cat: 'wisp', d_dust: 'cloud', cl_monk: 'bot', cl_kite: 'star', cl_goal: 'flag', cl_pile: 'coin', f_shell: 'egg', f_open: 'bubble', f_diver: 'bot', g_hand: 'up', fr_shiro: 'bot',
      fr_fruit: 'cone', cu_red: 'dot', cu_yel: 'dot', cu_ice: 'box', cu_spark: 'star', s_shiro: 'bot', ca_ball: 'dot', ca_mark: 'drop', ph_cam: 'bot', ph_back: 'card', es_hole: 'wisp',
      es_mark: 'dot', co_note: 'note', co_shiro: 'bot', co_violin: 'note', co_spot: 'dot', do_kuchi: 'bot', do_donut: 'coin', do_cup: 'cup', do_chef: 'bot', g_face0: 'dot', g_face1: 'dot',
      c_bits: 'poop', f_sandwich: 'sandwich', f_ramen: 'bowl', f_spaghetti: 'bowl', f_curry: 'bowl', f_sushi: 'rice', f_burger: 'bun' }; // prettier-ignore
    // Pictures to pair up: eight distinct kitchen dishes (k_d0..7), seven sea creatures (f_0..6), and eight studio photos (ph_0..7).
    const pairNo = /^(k_d|f_|ph_)(\d)$/.exec(role);
    if (pairNo) {
      const kind = pairNo[1], idx = Number(pairNo[2]), cx = w >> 1, cy = h >> 1;
      if (kind === 'k_d') {
        disc(c, cx, cy + 2, 10.5, 8.5, INKLINE);
        disc(c, cx, cy + 2, 9.5, 7.5, '#ffffff');
        disc(c, cx, cy + 2, 7.5, 5.5, '#e9f2fa');
        if (idx === 0) { // curry rice
          disc(c, cx - 2, cy + 1, 5, 3.5, '#fffdf6');
          disc(c, cx + 2, cy + 2, 5, 3.5, '#a85d28');
          c.fillStyle = '#f08a38'; c.fillRect(cx + 2, cy + 1, 2, 2);
        } else if (idx === 1) { // burger
          disc(c, cx, cy + 3, 6, 2.5, '#d99148');
          c.fillStyle = '#6e3b24'; c.fillRect(cx - 6, cy, 12, 3);
          c.fillStyle = '#5cc85c'; c.fillRect(cx - 6, cy - 1, 12, 2);
          disc(c, cx, cy - 2, 6, 3, '#e5a155');
        } else if (idx === 2) { // omurice with ketchup swirl
          disc(c, cx, cy + 1, 7, 4.5, '#ffd84a');
          c.fillStyle = '#e8456b'; c.fillRect(cx - 4, cy, 8, 2); c.fillRect(cx - 1, cy - 1, 3, 1);
        } else if (idx === 3) { // strawberry shortcake
          tri(c, cx, cy + 4, 6, 8, '#fff7e6');
          c.fillStyle = '#ffb8d0'; c.fillRect(cx - 4, cy + 1, 8, 2);
          disc(c, cx, cy - 3, 2.2, 2.2, '#e8456b');
        } else if (idx === 4) { // ramen bowl
          disc(c, cx, cy + 1, 7, 5, '#e85b48');
          disc(c, cx, cy, 6, 3.5, '#f6d27a');
          disc(c, cx - 2, cy, 2.2, 2, '#ffffff');
          c.fillStyle = '#ff7aa8'; c.fillRect(cx - 2, cy, 1, 1);
          c.fillStyle = '#4ab058'; c.fillRect(cx + 2, cy - 1, 2, 2);
        } else if (idx === 5) { // onigiri bento
          tri(c, cx - 2, cy + 4, 4, 7, '#ffffff');
          tri(c, cx + 3, cy + 4, 4, 7, '#ffffff');
          c.fillStyle = INKLINE; c.fillRect(cx - 3, cy + 2, 3, 3); c.fillRect(cx + 2, cy + 2, 3, 3);
        } else if (idx === 6) { // pancake stack
          for (const dy of [3, 1, -1]) { disc(c, cx, cy + dy, 6, 2.2, '#c97e32'); disc(c, cx, cy + dy - 0.6, 5.5, 1.8, '#f0b865'); }
          c.fillStyle = '#fff6b0'; c.fillRect(cx - 1, cy - 3, 3, 2);
        } else { // pudding parfait
          tri(c, cx, cy + 5, 5, 7, '#f6cc4a');
          c.fillStyle = '#7a3e1c'; c.fillRect(cx - 3, cy - 2, 6, 2);
          disc(c, cx + 2, cy - 3, 1.8, 1.8, '#e8456b');
        }
        return;
      }
      if (kind === 'f_') {
        box(c, 1, 1, w - 2, h - 2, '#e6fbff', '#2c82b8', 4);
        if (idx === 0) { // clownfish
          disc(c, cx, cy, 6.5, 4.5, '#ff7e38');
          c.fillStyle = '#ffffff'; c.fillRect(cx - 2, cy - 4, 2, 8); c.fillRect(cx + 2, cy - 3, 2, 6);
          tri(c, cx + 6, cy + 3, 3, 6, '#ff7e38');
          c.fillStyle = INKLINE; c.fillRect(cx - 4, cy - 1, 1, 2);
        } else if (idx === 1) { // pufferfish
          disc(c, cx, cy, 6.5, 6, '#f6cf58');
          disc(c, cx, cy + 2, 5, 3, '#fff6d6');
          c.fillStyle = INKLINE; c.fillRect(cx - 3, cy - 2, 1, 2); c.fillRect(cx + 2, cy - 2, 1, 2);
        } else if (idx === 2) { // pink octopus
          disc(c, cx, cy - 2, 5, 4.5, '#ff6f9c');
          c.fillStyle = '#ff6f9c';
          for (let k = -2; k <= 2; k++) c.fillRect(cx + k * 2 - 1, cy + 2, 2, 4);
          c.fillStyle = INKLINE; c.fillRect(cx - 2, cy - 2, 1, 2); c.fillRect(cx + 2, cy - 2, 1, 2);
        } else if (idx === 3) { // sea star
          stamp(c, 'star', cx - 6, cy - 6, 2, { y: '#ff8a48', Y: '#ffc48c' });
        } else if (idx === 4) { // pearl scallop
          disc(c, cx, cy + 2, 6.5, 4.5, '#c89ef2');
          disc(c, cx, cy, 5.5, 4, '#f0d8ff');
          disc(c, cx, cy + 1, 2.5, 2.5, '#ffffff');
        } else if (idx === 5) { // seahorse
          disc(c, cx, cy - 4, 3.2, 2.8, '#58cf8a');
          c.fillStyle = '#58cf8a'; c.fillRect(cx - 1, cy - 2, 4, 7); c.fillRect(cx - 3, cy - 4, 3, 2); c.fillRect(cx - 2, cy + 5, 3, 2);
          c.fillStyle = INKLINE; c.fillRect(cx - 1, cy - 5, 1, 1);
        } else { // jellyfish
          disc(c, cx, cy - 2, 6, 4.5, '#7cc6ff');
          c.fillStyle = '#9dd8ff';
          for (const dx of [-4, -1, 2, 4]) c.fillRect(cx + dx, cy + 2, 1, 5);
        }
        return;
      }
      box(c, 1, 1, w - 2, h - 2, '#ffffff', INKLINE, 2);
      c.fillStyle = '#1b2158';
      c.fillRect(4, 4, w - 8, h - 11);
      if (idx === 0) { // ringed planet
        disc(c, cx, cy - 2, 6, 6, '#ff8fb8');
        c.fillStyle = '#ffe07a'; c.fillRect(cx - 9, cy - 2, 18, 2);
      } else if (idx === 1) { // crescent moon
        disc(c, cx, cy - 2, 6.5, 6.5, '#ffe57a');
        disc(c, cx + 3, cy - 4, 5, 5, '#1b2158');
      } else if (idx === 2) { // comet
        for (let k = 4; k >= 1; k--) { c.fillStyle = '#7cd8ff'; c.fillRect(cx - 2 + k * 2, cy - 1 - k, 3, 2); }
        disc(c, cx - 3, cy, 3.5, 3.5, '#fff6a8');
      } else if (idx === 3) { // saucer
        disc(c, cx, cy - 4, 4, 3, '#9ef6ee');
        disc(c, cx, cy - 1, 8, 3, '#ff7ac6');
      } else if (idx === 4) { // twin stars
        stamp(c, 'star', cx - 9, cy - 8, 1, { y: '#ffd24a', Y: '#ffffff' });
        stamp(c, 'star', cx + 1, cy - 4, 1, { y: '#ff9ad0', Y: '#ffffff' });
      } else if (idx === 5) { // cosmic crystal
        tri(c, cx, cy + 4, 5, 11, '#4ce8d8');
        tri(c, cx, cy + 4, 2, 9, '#ffffff');
      } else if (idx === 6) { // mini rocket
        c.fillStyle = '#ffffff'; c.fillRect(cx - 2, cy - 7, 5, 8);
        c.fillStyle = '#ff5a7a'; c.fillRect(cx - 1, cy - 9, 3, 2); c.fillRect(cx - 4, cy - 1, 2, 3); c.fillRect(cx + 3, cy - 1, 2, 3);
      } else { // rainbow cloud
        ['#ff6f96', '#ffd23f', '#5ce6d8'].forEach((col, r) => disc(c, cx, cy, 8 - r * 1.6, 6 - r * 1.3, col));
        cloudArt(c, cx - 4, cy + 1, 3.5);
        cloudArt(c, cx + 5, cy + 1, 3.5);
      }
      return;
    }
    const FLAT = {
      v_bg: '#ff9d8c',
      k_bg: '#fff0cf',
      d_bg: '#dff1fb',
      cl_bg: '#a9b8ff',
      f_bg: '#62d0ee',
      fr_bg: '#7fdc7a',
      fr_bg1: '#7fdc7a',
      cu_bg: '#dff6ff',
      ph_bg: '#ffc4dc',
      es_bg: '#0d1140',
      co_bg: '#3a2f9a',
      do_bg: '#ffe48a',
    };
    if (FLAT[role]) {
      c.fillStyle = FLAT[role];
      c.fillRect(0, 0, w, h);
      c.fillStyle = 'rgba(255,255,255,.16)';
      for (let y = 10 + f * 6; y < h; y += 26) c.fillRect(0, y, w, 3);
      return;
    }
    if (role === 'g_frame') {
      // a hollow frame around the chosen card
      c.fillStyle = pal ? '#f2c200' : '#22c8e8';
      c.fillRect(3, 1, w - 6, 3);
      c.fillRect(3, h - 4, w - 6, 3);
      c.fillRect(1, 3, 3, h - 6);
      c.fillRect(w - 4, 3, 3, h - 6);
      return;
    }
    if (/^th_/.test(role)) return box(c, 2, 2, w - 4, h - 4, '#eef4ff');
    if (role === 'v_bar' || role === 'es_gauge' || role === 'ca_gauge') {
      const tall = h > w,
        cols = role === 'es_gauge' ? ['#e8456b', '#f2c200', '#3dae5b'] : role === 'ca_gauge' ? ['#3a8fe0', '#f2c200', '#f08a38', '#e8456b'] : ['#f2c200', '#3dae5b', '#3a8fe0'];
      box(c, tall ? 1 : 2, tall ? 2 : h / 2 - 5, tall ? w - 2 : w - 4, tall ? h - 4 : 10, '#ffffff', '#1c2a6a', 2);
      cols.forEach((col, i) => {
        c.fillStyle = col;
        if (tall) c.fillRect(3, 4 + (i * (h - 8)) / cols.length, w - 6, (h - 8) / cols.length);
        else c.fillRect(4 + (i * (w - 8)) / cols.length, h / 2 - 3, (w - 8) / cols.length, 6);
      });
      return;
    }
    if (role === 'v_mark') {
      c.fillStyle = '#e8456b';
      return c.fillRect(1, 1, w - 2, h - 2);
    }
    if (role === 'co_beam') {
      c.fillStyle = ['rgba(255,150,200,.45)', 'rgba(255,240,140,.45)', 'rgba(120,230,240,.45)'][pal] || 'rgba(255,255,255,.4)';
      c.beginPath();
      c.moveTo(w * 0.4, 0);
      c.lineTo(w * 0.6, 0);
      c.lineTo(w, h);
      c.lineTo(0, h);
      return c.fill();
    }
    if (role === 'co_crowd' || role === 'k_table' || role === 'cu_goal' || role === 'm_shelf' || role === 'm_shelf2' || role === 'd_vac') {
      c.fillStyle = { co_crowd: '#b04ad0', k_table: '#f4e2b8', cu_goal: '#39c6c0', m_shelf: '#eaf6ff', m_shelf2: '#eaf6ff', d_vac: '#f2c200' }[role];
      return c.fillRect(0, role === 'co_crowd' ? h / 2 + (f % 2) * 2 : 0, w, h);
    }
    if (role === 'es_swirl') return paintLite(c, 'swirl', w, h, f, n, pal);
    if (EMO[role]) {
      const remap =
        role === 'f_spaghetti'
          ? { r: '#f08a38', R: '#ffc56b' }
          : role === 'f_curry'
            ? { r: '#3a8fe0', R: '#9dd2ff' }
            : role === 'g_flag' && pal
              ? { f: '#ffffff' }
              : role === 'star3' && f === 0
                ? { y: '#9aa3b5', Y: '#c7cedb' }
                : role === 'e_zzz'
                  ? { k: '#3a4fb0' }
                  : role === 'gheart' && pal
                    ? { r: '#8a90a8', R: '#b7bccb' }
                    : role === 'cu_red'
                      ? { w: '#e8456b' }
                      : role === 'cu_yel'
                        ? { w: '#f2c200' }
                        : role === 'ca_ball'
                          ? { w: '#ff9ac8' }
                          : null;
      if (role === 'warning') {
        c.fillStyle = '#f2c200';
        for (let i = 0; i < w; i += 16) {
          c.fillRect(i, 0, 8, 14);
          c.fillRect(i + 8, h - 14, 8, 14);
        }
      }
      if (role === 'g_cards' && f)
        return box(c, 2, 1, w - 4, h - 2, '#ffffff', '#3a8fe0', 3) || fitIcon(c, ['heart', 'star', 'note', 'leaf', 'sun', 'drop'][f - 1], 0, 0, w, h, null, 8);
      return fitIcon(c, EMO[role], f && /^(e_|ic_)/.test(role) ? 1 : 0, 0, w, h, remap);
    }
    if (role === 'cellbg') {
      c.fillStyle = '#8fd0ea';
      c.fillRect(0, 0, w, h);
      const rnd = seeded(11 + f);
      for (let i = 0; i < 40; i++) disc(c, rnd() * w, rnd() * h, 6 + rnd() * 10, 6 + rnd() * 10, ['rgba(255,170,200,.5)', 'rgba(120,230,210,.5)', 'rgba(255,255,255,.25)'][i % 3]);
      return;
    }
    if (role === 'organelles') return disc(c, w / 2, h / 2, 9, 6 + (f % 3), ['#3dae8b', '#ee6fb6', '#f2c85a', '#6f7bd6'][f % 4]);
    if (role === 'cellbig') return disc(c, w / 2, h / 2, 24, 22, '#ffb1dc') || disc(c, w / 2, h / 2, 16 - f * 2, 14, '#5fd6c8');
    if (role === 'count') {
      c.font = '900 40px "DM Sans", system-ui, sans-serif';
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.lineWidth = 5;
      c.strokeStyle = '#ffe07a';
      c.fillStyle = '#f0562a';
      c.strokeText(String(f + 1), w / 2, h / 2 + 2);
      return c.fillText(String(f + 1), w / 2, h / 2 + 2);
    }
    if (role === 'c_planet') return globe(c, w / 2, h / 2, w / 2 - 4, '#3aa9f0', '#58d08a', 7);
    if (role === 'rank') {
      for (let i = 0; i < 3; i++) stamp(c, 'star', 2 + i * 21, 10, 3, i < f ? null : { y: '#9aa3b5', Y: '#c7cedb' });
      return;
    }
    if (role === 'cheerstars') {
      for (let i = 0; i < 7; i++) stamp(c, 'star', 8 + i * 17, 20 + Math.abs(3 - i) * 9, 2);
      return;
    }
    if (role === 'minigame' || role === 'title' || role === 'lablogo' || role === 'l_title' || role === 'l_logo' || role === 'hbd') {
      c.fillStyle = role === 'lablogo' || role === 'l_logo' ? '#1487d8' : role === 'minigame' || role === 'hbd' ? 'rgba(0,0,0,0)' : '#1c2a9a';
      c.fillRect(0, 0, w, h);
      return globe(c, w / 2, h / 2 - (role === 'minigame' ? 6 : 12), Math.min(w, h) / 5, '#3aa9f0', '#58d08a', 5);
    }
    if (role === 'm_room' || role === 'm_floor' || role === 'g_table') {
      c.fillStyle = role === 'm_room' ? '#cfeeff' : role === 'm_floor' ? '#fff3d6' : 'rgba(0,0,0,0)';
      c.fillRect(0, 0, w, h);
      if (role === 'g_table') disc(c, w / 2, h / 2, w / 2 - 4, h / 2 - 8, '#d94a3a');
      return;
    }
    if (role === 'm_baby' || role === 'm_face') {
      disc(c, w / 2, h / 2, w / 2 - 4, h / 2 - 5, ['#ffd84a', '#ffe58a', '#ff9a8a', '#9fe08a', '#ffb1dc', '#c8a9ff'][pal] || '#ffe58a');
      c.fillStyle = '#1c2a4a';
      c.fillRect(w / 2 - 6, h / 2 - 3, 3, f === 2 ? 1 : 3);
      c.fillRect(w / 2 + 4, h / 2 - 3, 3, f === 2 ? 1 : 3);
      return c.fillRect(w / 2 - 2, h / 2 + 4, 5, f === 2 || f === 3 ? 4 : 1);
    }
    if (/^c_bg/.test(role)) return paintScene(c, w, h, ['land', 'tropical', 'sky', 'ice', 'sky'][Number(role[4])], 0, 'far');
    if (/^j_/.test(role))
      return mid('sn_juice', {
        C: { red: '#f0564a', blue: '#3a6fe0', green: '#3dbe5b', pink: '#ffb1dc', sky: '#a9e4ff', purple: '#c8a9ff', vivid: '#f2b632', pastel: '#f4f4ff', orange: '#ff9a3c', white: '#eef7ff' }[role.slice(2)],
      });
    if (/^s_/.test(role)) return mid(/tea|soda/.test(role) ? 'cup' : /cake|pudding|donut/.test(role) ? 'cake' : 'cone');
    if (toyPictures[role]) return paintToy(c, role, w, h);
    if (role === 'l_dodo' || role === 'l_dodoface') {
      disc(c, w / 2, h * 0.56, w * 0.36, h * 0.36, '#1c2a6a');
      disc(c, w / 2, h * 0.56, w * 0.36 - 2, h * 0.36 - 2, '#ffe14a');
      c.fillStyle = '#1c2a4a';
      c.fillRect(w * 0.4, h * 0.44, 4, 4);
      c.fillStyle = '#ff6fa0';
      return c.fillRect(w * 0.3, h * 0.56, w * 0.18, 5 + (f ? 3 : 0));
    }
    if (role === 'l_eggcrack') return fitIcon(c, 'egg', f ? (f - 1) * 2 - 1 : 0, 0, w, h, { c: '#ffe07a' }, 12);
    if (role === 'l_fthumb') return paintScene(c, w, h, ['land', 'water', 'sky', 'forest', 'tropical', 'ice', 'cosmic', 'newtama', 'tama'][f] || 'land', 0, 'far');
    if (role === 'l_fball')
      return globe(
        c,
        w / 2,
        h / 2,
        w / 2 - 4,
        (FIELD_TONES[['land', 'water', 'sky', 'forest', 'tropical', 'ice', 'cosmic', 'newtama', 'tama'][f]] || FIELD_TONES.land)[1],
        '#ffffff',
        3 + f,
      );
    if (role === 'l_popper') return mid('star');
    if (role === 'l_ticket') return box(c, 6, h / 2 - 20, w - 12, 40, '#fff6c4');
    if (role === 'l_room' || role === 'l_craft') return paintRoom(c, w, h, role === 'l_craft' ? -1 : pal);
    if (role === 'l_garden' || role === 'l_path') {
      paintScene(c, w, h, 'land', 0, role === 'l_path' ? 'near' : 'far');
      if (role === 'l_garden') {
        // a low fence along the back of the Garden
        const y = Math.floor(h * 0.37) + 3;
        c.fillStyle = '#ffffff';
        c.fillRect(0, y - 6, w, 2);
        for (let x = 3; x < w; x += 9) c.fillRect(x, y - 9, 3, 9);
      }
      return;
    }
    if (/^l_(room|craft|path|garden|note|face|banner|bg|frame|door|board|card|stripe|notes)/.test(role)) {
      c.fillStyle = {
        room: '#bfeaf2',
        craft: '#ffd9b8',
        path: '#bfe8a8',
        garden: '#a8e89a',
        note: '#fffbe8',
        face: '#dff3ff',
        banner: 'rgba(0,0,0,0)',
        bg: '#9ad9f2',
        frame: '#22b8ee',
        door: 'rgba(0,0,0,0)',
        board: '#e8d2a8',
        card: '#ffffff',
        stripe: '#cfe6ff',
        notes: '#f4f7ff',
      }[role.match(/^l_([a-z]+)/)[1]];
      c.fillRect(0, 0, w, h);
      if (role === 'l_frame') box(c, 12, 34, w - 24, h - 44, '#12127a', '#ffffff', 6);
      if (role === 'l_room' || role === 'l_craft') {
        c.fillStyle = role === 'l_room' ? '#3ac6ea' : '#ff9a8a';
        c.fillRect(0, h * 0.66, w, h * 0.34);
      }
      if (/door/.test(role)) box(c, 8, 4, w - 16, h - 4, ['#f2a03a', '#3a8fe0', '#ee6fb6', '#3dae5b'][Number(role.slice(-1))], '#1c2a6a', 6);
      if (role === 'l_card') {
        box(c, 2, 2, w - 4, h - 4, ['#eef0f4', '#dff8dc', '#dbeeff', '#fff3c4', '#ffe0f4'][f]);
        for (let i = 0; i < 5; i++) stamp(c, 'star', 12 + i * 16, h - 28, 2, i <= f ? null : { y: '#9aa3b5', Y: '#c7cedb' });
      }
      return;
    }
    return mid('dot', { w: 'rgba(255,255,255,.6)' });
  }
  // Turn the picture just drawn by quarter turns (used for arrows that point four ways).
  function rot(c, w, h, quarter) {
    if (!quarter) return;
    const copy = mk(w, h);
    copy.c.drawImage(c.canvas, 0, 0);
    c.clearRect(0, 0, w, h);
    c.save();
    c.translate(w / 2, h / 2);
    c.rotate((quarter * Math.PI) / 2);
    c.drawImage(copy.cv, -w / 2, -h / 2);
    c.restore();
  }
  function lite(role, w, h, n, pal = 0) {
    const key = role + '|' + w + 'x' + h + '|' + n + '|' + pal;
    let s = liteCache.get(key);
    if (s) return s;
    const cols = Math.min(n, Math.max(1, Math.floor(2048 / w)));
    const m = mk(w * cols, h * Math.ceil(n / cols));
    for (let f = 0; f < n; f++) {
      m.c.save();
      m.c.translate((f % cols) * w, Math.floor(f / cols) * h);
      m.c.beginPath();
      m.c.rect(0, 0, w, h);
      m.c.clip();
      paintLite(m.c, role, w, h, f, n, pal);
      m.c.restore();
    }
    s = { src: m.cv, w, h, n, cols, lite: true };
    liteCache.set(key, s);
    return s;
  }
  function liteScene(fid, kind, variant, w, h) {
    const key = 'scene|' + fid + '|' + kind + '|' + variant + '|' + w + 'x' + h;
    let s = liteCache.get(key);
    if (s) return s;
    const m = mk(w, h);
    paintScene(m.c, w, h, fid, variant, kind);
    s = { src: m.cv, w, h, n: 1, cols: 1, lite: true };
    liteCache.set(key, s);
    return s;
  }
  // The guide's own egg for each field: cream, with bands and spots in that field's colours. Two frames; the second
  // leans a little, for the wobble before it hatches.
  const EGG_STYLE = { land: 'zigzag', water: 'waves', sky: 'spots', forest: 'zigzag', tropical: 'rays', ice: 'spots', cosmic: 'stars', newtama: 'waves', tama: 'rays' };
  function eggArt(fid) {
    const key = 'egg|' + fid;
    let s = liteCache.get(key);
    if (s) return s;
    const m = mk(64, 32),
      T = FIELD_TONES[fid] || FIELD_TONES.land,
      style = EGG_STYLE[fid] || 'zigzag',
      dark = fid === 'cosmic',
      shell = dark ? '#3a3a8a' : '#fff8e6',
      shade = dark ? '#2a2a6a' : '#f0dcc0',
      cy = 17,
      ry = 12.5;
    // half the egg's width at row y: narrower towards the top
    const half = (y) => {
      const u = (y - cy) / ry;
      return Math.abs(u) >= 1 ? -1 : 10 * Math.sqrt(1 - u * u) * (u < 0 ? 1 + u * 0.2 : 1);
    };
    for (let f = 0; f < 2; f++)
      for (let y = 4; y <= 30; y++) {
        const hw = half(y);
        if (hw < 0) continue;
        const lean = f ? Math.round((cy - y) / 7) : 0,
          x0 = Math.round(16 - hw) + lean,
          x1 = Math.round(16 + hw) + lean;
        for (let x = x0; x <= x1; x++) {
          const u = (x - lean - 16) / 10,
            v = (y - cy) / ry,
            edge = x === x0 || x === x1 || half(y - 1) < 0 || half(y + 1) < 0;
          let col = u * 0.7 + v * 0.7 > 0.55 ? shade : shell;
          const wave = Math.sin((x - lean) * 0.9) * 1.6;
          if (style === 'zigzag') {
            const z = Math.abs(((x - lean + 40) % 6) - 3);
            if (Math.abs(y - 14 - z) < 1.2) col = T[1];
            else if (Math.abs(y - 21 - z) < 1.2) col = T[3];
            else if (y > 24 && (x - lean) % 4 === 0 && y % 2 === 0) col = T[0];
          } else if (style === 'waves') {
            if (Math.abs(y - 12 - wave) < 1.1) col = T[1];
            else if (Math.abs(y - 18 - wave) < 1.6) col = T[3];
            else if (Math.abs(y - 24 - wave) < 1.1) col = T[0];
          } else if (style === 'rays') {
            const a = Math.atan2(y - 19, x - lean - 16),
              r = Math.hypot(x - lean - 16, y - 19);
            if (r < 3.4) col = T[3];
            else if (r < 8 && Math.floor((a + Math.PI) / (Math.PI / 4)) % 2 === 0) col = T[0];
            else if (y < 10 && (x - lean + y) % 3 === 0) col = T[1];
          } else {
            // spots or stars: scattered marks that keep their places
            const gx = Math.floor((x - lean + 2) / 5),
              gy = Math.floor((y + (gx % 2) * 3) / 6),
              px = (x - lean + 2) % 5,
              py = (y + (gx % 2) * 3) % 6,
              mark = style === 'stars' ? (px === 2 && py > 0 && py < 4) || (py === 2 && px > 0 && px < 4) : (px - 2) ** 2 + (py - 2) ** 2 <= 1 || (px === 1 && py === 1);
            if (mark) col = [T[1], T[3], T[0]][(gx + gy * 2) % 3];
          }
          // a soft light at the top left
          if ((u + 0.45) ** 2 + (v + 0.5) ** 2 < 0.035) col = '#ffffff';
          m.c.fillStyle = edge ? '#1c2a4a' : col;
          m.c.fillRect(f * 32 + x, y, 1, 1);
        }
      }
    s = { src: m.cv, w: 32, h: 32, n: 2, cols: 2, lite: true };
    liteCache.set(key, s);
    return s;
  }
  function liteIcon(name, w, h, n = 2, remap = null) {
    const key = 'icon|' + name + '|' + w + '|' + n + '|' + JSON.stringify(remap);
    let s = liteCache.get(key);
    if (s) return s;
    const m = mk(w * n, h);
    for (let f = 0; f < n; f++) fitIcon(m.c, name, f * w, 0, w, h, remap);
    s = { src: m.cv, w, h, n, cols: n, lite: true };
    liteCache.set(key, s);
    return s;
  }

  /* ---------- Guide graphics drawn live, every frame: space ---------- */
  // A planet in each field's own colours that turns slowly (the Space view, the title screen, the Egg Bang). Its
  // surface is a strip that wraps round (TW x TH, painted once per field) laid onto a ball row by row, with clouds
  // that drift a little faster; light comes from the upper left. Higher planet levels add a ring, a moon and a
  // satellite. All of it is this site's own: simple shapes, not the device's pictures.
  const TW = 96,
    TH = 48;
  const skins = new Map();
  function planetSkin(fid) {
    let sk = skins.get(fid);
    if (sk) return sk;
    const P = SCENES[fid] || SCENES.land,
      rnd = seeded(fid.length * 131 + fid.charCodeAt(0) * 17 + 3),
      one = mk(TW, TH),
      s = one.c,
      fog = mk(TW, TH),
      k = fog.c;
    // A blob that wraps round the strip, and a row of colour across it.
    const blob = (cx, x, y, rx, ry, col) => [-TW, 0, TW].forEach((dx) => disc(cx, x + dx, y, rx, ry, col));
    const row = (y, hgt, col) => ((s.fillStyle = col), s.fillRect(0, y, TW, hgt));
    const land = (cols, n, big = 1) => {
      for (let i = 0; i < n; i++) {
        const x = rnd() * TW,
          y = 8 + rnd() * (TH - 16),
          rx = (5 + rnd() * 8) * big,
          ry = (3 + rnd() * 5) * big;
        if (cols[2]) blob(s, x, y, rx + 1.5, ry + 1.5, cols[2]); // shore
        blob(s, x, y, rx, ry, cols[0]);
        for (let j = 0; j < 3; j++) blob(s, x + (rnd() - 0.5) * rx * 1.6, y + (rnd() - 0.5) * ry, rx * 0.55, ry * 0.6, cols[0]);
        blob(s, x + (rnd() - 0.5) * rx * 0.6, y + (rnd() - 0.4) * ry * 0.5, rx * 0.4, ry * 0.4, cols[1]);
      }
    };
    const dots = (n, cols, y0 = 4, y1 = TH - 4) => {
      for (let i = 0; i < n; i++) {
        s.fillStyle = cols[i % cols.length];
        s.fillRect(Math.floor(rnd() * TW), Math.floor(y0 + rnd() * (y1 - y0)), 1, 1);
      }
    };
    let halo = '#9fdcff',
      ring = ['#ffe9a8', '#e8c77a'],
      clouds = 7;
    switch (P.deco) {
      case 'sea': // an ocean world with sandy islands and coral
        row(0, TH, '#2a7fd2');
        for (let i = 0; i < 14; i++) blob(s, rnd() * TW, rnd() * TH, 6 + rnd() * 9, 3 + rnd() * 4, '#3a96e2');
        land(['#f4e6b0', '#ffb1cc', '#64c3f2'], 7, 0.55);
        halo = '#8fd8ff';
        ring = ['#c9f2ff', '#8fd0ea'];
        break;
      case 'clouds': // a soft world of pastel bands
        ['#f9dcf2', '#ffcfe6', '#f3e6ff', '#ffffff', '#ddd2fb', '#fff1dc', '#ffd6ea', '#e9dcff'].forEach((col, i) => {
          for (let x = 0; x < TW; x++) {
            s.fillStyle = col;
            s.fillRect(x, Math.round(i * 6 + Math.sin((x / TW) * Math.PI * 4 + i) * 1.5), 1, 7);
          }
        });
        blob(s, TW * 0.3, TH * 0.6, 7, 4, '#ffffff');
        blob(s, TW * 0.3, TH * 0.6, 4, 2, '#ffd6ea');
        halo = '#ffd6f0';
        ring = ['#ffffff', '#ffcfe6'];
        clouds = 3;
        break;
      case 'pines': // deep forest with lakes
        row(0, TH, '#3a9c76');
        land(['#2f8a64', '#246e50'], 10, 0.8);
        for (let i = 0; i < 6; i++) blob(s, rnd() * TW, 8 + rnd() * (TH - 16), 3 + rnd() * 3, 2 + rnd() * 2, '#5fc8e0');
        dots(40, ['#58c08c', '#1f5e48']);
        halo = '#aef0d2';
        ring = ['#d8fbe9', '#8fd8b4'];
        break;
      case 'palms': // turquoise sea and sandy islands
        row(0, TH, '#2fbde0');
        for (let i = 0; i < 10; i++) blob(s, rnd() * TW, rnd() * TH, 6 + rnd() * 8, 3 + rnd() * 3, '#56d2ee');
        land(['#ffe08a', '#59cf7c', '#a6f0ff'], 8, 0.6);
        halo = '#bff4ff';
        ring = ['#fff3c4', '#ffd27a'];
        break;
      case 'peaks': // ice, cracks and dark water
        row(0, TH, '#e9f6fd');
        for (let i = 0; i < 8; i++) blob(s, rnd() * TW, 8 + rnd() * (TH - 16), 4 + rnd() * 7, 2 + rnd() * 3, '#7fb6d6');
        for (let i = 0; i < 18; i++) {
          s.fillStyle = '#b4dcf2';
          const x = Math.floor(rnd() * TW),
            y = Math.floor(rnd() * TH);
          for (let j = 0; j < 6; j++) s.fillRect((x + j) % TW, y + Math.round(Math.sin(j) * 1.2), 1, 1);
        }
        halo = '#e4f6ff';
        ring = ['#ffffff', '#bfe3f5'];
        clouds = 4;
        break;
      case 'craters': // a violet world with glowing craters
        row(0, TH, '#6a5fd2');
        for (let i = 0; i < 12; i++) blob(s, rnd() * TW, rnd() * TH, 5 + rnd() * 8, 2 + rnd() * 4, '#5a4fc0');
        for (let i = 0; i < 16; i++) {
          const x = rnd() * TW,
            y = 6 + rnd() * (TH - 12),
            r = 1.5 + rnd() * 2.5,
            glow = i % 3 === 0;
          blob(s, x, y, r + 1, r * 0.7 + 1, glow ? '#38d6c8' : '#8f84ea');
          blob(s, x, y + 0.5, r, r * 0.6, '#433a9e');
        }
        dots(30, ['#ff9ad0', '#b8fff4', '#ffffff']);
        halo = '#c7a9ff';
        ring = ['#38d6c8', '#ff9ad0'];
        clouds = 0;
        break;
      case 'town': { // green or amber land, rivers and little roofs
        const water = fid === 'tama' ? '#db985a' : '#58b8e8', waterRGB = hexRGB(water);
        row(0, TH, water);
        land(fid === 'tama' ? ['#e2c684', '#af9f68', '#f5e6af'] : ['#9fd65a', '#7fc04a', '#e9dca0'], 9, 0.9);
        for (let i = 0; i < 26; i++) {
          const x = Math.floor(rnd() * TW),
            y = Math.floor(8 + rnd() * (TH - 16));
          const sample = s.getImageData(x, y, 1, 1).data;
          if (waterRGB.every((channel, j) => channel === sample[j])) continue; // roofs only on land
          s.fillStyle = ['#e8705f', '#f2a03a', '#ffffff'][i % 3];
          s.fillRect(x, y, 2, 1);
        }
        halo = '#ffe7b0';
        ring = ['#fff0c8', '#f2c46a'];
        break;
      }
      default: // 'trees': seas and green continents
        row(0, TH, '#3393e2');
        for (let i = 0; i < 10; i++) blob(s, rnd() * TW, rnd() * TH, 6 + rnd() * 9, 3 + rnd() * 4, '#2a84d6');
        land(['#5cc86c', '#3fa45a', '#efe3a6'], 7);
        dots(24, ['#2f8a4a', '#8fe08a']);
    }
    if (P.deco !== 'clouds' && P.deco !== 'craters') {
      // ice at the poles
      for (let x = 0; x < TW; x++) {
        s.fillStyle = '#f4fbff';
        s.fillRect(x, 0, 1, 2 + Math.round(1 + Math.sin(x / 7) * 1.2));
        s.fillRect(x, TH - 2 - Math.round(1 + Math.cos(x / 9) * 1.2), 1, 4);
      }
    }
    for (let i = 0; i < clouds; i++) {
      const x = rnd() * TW,
        y = 6 + rnd() * (TH - 12),
        len = 8 + rnd() * 14;
      for (let j = 0; j < len; j += 3) [-TW, 0, TW].forEach((dx) => disc(k, x + j + dx, y + Math.sin(j / 4) * 1.5, 3 + rnd() * 2, 1 + rnd(), 'rgba(255,255,255,.82)'));
    }
    // Two copies side by side, so half the strip can always be read in one piece.
    const twice = (src) => {
      const m = mk(TW * 2, TH);
      m.c.drawImage(src.cv, 0, 0);
      m.c.drawImage(src.cv, TW, 0);
      return m.cv;
    };
    sk = { surf: twice(one), fog: clouds ? twice(fog) : null, halo, ring };
    skins.set(fid, sk);
    return sk;
  }
  // Light and shadow over a ball of radius r, in bands, as pixel art does it; and the glow of air round it.
  const inBall = (x, y, r) => x * x + y * y <= r * r + r * 0.6;
  const shades = new Map();
  function shadeOf(r, halo) {
    const key = r + halo;
    let m = shades.get(key);
    if (m) return m;
    const pad = 4,
      size = r * 2 + 1 + pad * 2;
    m = mk(size, size);
    const L = [-0.52, -0.62, 0.58];
    for (let y = -r - pad; y <= r + pad; y++)
      for (let x = -r - pad; x <= r + pad; x++) {
        let col = null;
        if (inBall(x, y, r)) {
          const nx = x / r,
            ny = y / r,
            nz = Math.sqrt(Math.max(0, 1 - nx * nx - ny * ny)),
            d = nx * L[0] + ny * L[1] + nz * L[2];
          col = d < -0.25 ? 'rgba(8,12,52,.62)' : d < 0.02 ? 'rgba(8,12,52,.42)' : d < 0.28 ? 'rgba(8,12,52,.2)' : d > 0.86 ? 'rgba(255,255,255,.3)' : null;
          if (!inBall(x - 1, y - 1, r) && d > 0.2) col = 'rgba(255,255,255,.38)'; // a lit rim
        } else {
          const out = Math.sqrt(x * x + y * y) - r;
          if (out < 3.5) col = halo + ['8c', '55', '2a', '12'][Math.max(0, Math.floor(out))];
        }
        if (!col) continue;
        m.c.fillStyle = col;
        m.c.fillRect(x + r + pad, y + r + pad, 1, 1);
      }
    shades.set(key, m);
    return m;
  }
  // A small grey moon, lit from the upper left.
  function moon(c, x, y, r) {
    disc(c, x, y, r, r, '#b8bfd6');
    disc(c, x + 1, y + 1, r - 1, r - 1, '#8a90ac');
    disc(c, x - 1, y - 1, r - 1, r - 1, '#d9def0');
    c.fillStyle = '#9aa0bc';
    c.fillRect(Math.round(x), Math.round(y - 1), 1, 1);
  }
  // Half a ring round the planet: the back half before the planet is drawn, the front half after.
  const ringLayers = new Map();
  function ringHalf(c, cx, cy, r, cols, front) {
    const key = [r, cols[0], cols[1], front].join('/'),
      rx = Math.ceil(r * 1.7), ry = Math.ceil(r * 0.4) + 3;
    let ring = ringLayers.get(key);
    if (!ring) {
      ring = mk(rx * 2 + 1, ry * 2 + 1);
      // Light from the upper left picks out two fine bands. The texture is stationary,
      // so both halves cost only two blits per frame even when the moon is moving.
      const tracks = [
        [1, front ? cols[0] : mix(cols[0], '#46315b', 0.34)],
        [0.97, front ? cols[1] : mix(cols[1], '#46315b', 0.4)],
        [0.88, front ? mix(cols[0], '#fff9e6', 0.28) : cols[1]],
      ];
      for (const [scale, col] of tracks) {
        const radius = Math.floor(rx * scale);
        ring.c.fillStyle = col;
        for (let x = -radius; x <= radius; x++) {
          const arc = r * 0.38 * scale * Math.sqrt(1 - (x / radius) ** 2);
          const y = ry + Math.round((front ? arc : -arc) - (x / rx) * 2);
          ring.c.fillRect(rx + x, y, 1, 1);
        }
      }
      ringLayers.set(key, ring);
    }
    c.drawImage(ring.cv, cx - rx, cy - ry);
  }
  // stage 0-8 grows the planet and adds its ring (3), moon (5) and satellite (7). o: { sad, plain (no ring, moon
  // or satellite), face (0 calm, 1 blink, 3 happy, 4 sad: planetFace) }
  function planetLive(c, fid, stage, cx, cy, t, o = {}) {
    t = sceneryTime(t);
    const sk = planetSkin(fid),
      r = 18 + Math.min(8, stage),
      spin = (((t * 2.2) % TW) + TW) % TW,
      orbit = t * 0.6,
      extra = !o.plain;
    const moonAt = () => [cx + Math.cos(orbit) * (r + 13), cy + Math.sin(orbit) * (r * 0.42) - 4, Math.sin(orbit) > 0];
    if (extra && stage >= 5 && !moonAt()[2]) moon(c, ...moonAt().slice(0, 2), 3);
    if (extra && stage >= 3) ringHalf(c, cx, cy, r, sk.ring, false);
    const sh = shadeOf(r, sk.halo);
    for (let y = -r; y <= r; y++) {
      const hw = Math.floor(Math.sqrt(Math.max(0, r * r + r * 0.6 - y * y)));
      if (hw < 0) continue;
      const v = Math.min(TH - 1, Math.floor((Math.asin(Math.max(-1, Math.min(1, y / r))) / Math.PI + 0.5) * TH));
      c.drawImage(sk.surf, spin, v, TW / 2, 1, cx - hw, cy + y, hw * 2 + 1, 1);
      if (sk.fog) c.drawImage(sk.fog, (spin * 1.7) % TW, v, TW / 2, 1, cx - hw, cy + y, hw * 2 + 1, 1);
    }
    c.drawImage(sh.cv, cx - r - 4, cy - r - 4);
    if (o.sad) {
      c.save();
      c.globalAlpha = 0.55;
      disc(c, cx, cy, r, r, '#7c8396');
      c.restore();
    }
    if (o.face !== undefined) planetFace(c, Math.round(cx), Math.round(cy), r, o.sad ? 4 : o.face, t);
    if (extra && stage >= 3) ringHalf(c, cx, cy, r, sk.ring, true);
    if (extra && stage >= 5 && moonAt()[2]) moon(c, ...moonAt().slice(0, 2), 3);
    if (extra && stage >= 7) {
      // a satellite, its panels catching the light now and then
      const a = -t * 0.9 + 2,
        x = Math.round(cx + Math.cos(a) * (r + 7)),
        y = Math.round(cy - r * 0.55 + Math.sin(a) * 5);
      c.fillStyle = '#9dd2ff';
      c.fillRect(x - 3, y, 2, 1);
      c.fillRect(x + 2, y, 2, 1);
      c.fillStyle = Math.floor(t * 2) % 3 ? '#ffffff' : '#ff6f8f';
      c.fillRect(x, y, 1, 1);
    }
  }
  // The sky behind, as Bandai's captures of Tama Space paint it (the how-to page's TAMA SPACE and space-travel
  // pictures): a deep navy sky crossed from the upper right to the left by a band of the Milky Way, thick with fine
  // star dust, and bright yellow five-pointed stars that twinkle. The guide's own drawing: the band's dust takes a
  // little of the field's colour, and the stars sit where a seeded shuffle puts them.
  const NEBULA = {
    trees: ['#2f8fd0', '#3fd0b8'],
    sea: ['#2468d8', '#38c0f0'],
    clouds: ['#d070c8', '#8f74e0'],
    pines: ['#2fa88a', '#5fd0a0'],
    palms: ['#2fb8d8', '#f0c060'],
    peaks: ['#7fb0e8', '#e0f4ff'],
    craters: ['#c050d0', '#6040e0'],
    town: ['#e08a50', '#d060a0'],
  };
  // Where the middle of the band crosses each column of the 128-wide screen.
  const bandY = (x) => 86 - x * 0.42;
  // A five-pointed star five pixels wide, and the small four-pointed glint.
  const STAR5 = ['..#..', '.###.', '#####', '.###.', '.#.#.'];
  const skies = new Map();
  function skyOf(fid) {
    let sk = skies.get(fid);
    if (sk) return sk;
    const P = SCENES[fid] || SCENES.land,
      rnd = seeded(fid.length * 53 + 7),
      neb = mk(128, 128),
      n = neb.c;
    bands(n, 128, 0, 128, ['#04043f', '#07075c', '#0a0a6c', '#07075c', '#050548'], 14);
    // The band: two lighter layers of navy with soft, uneven edges, a little wider on the left.
    for (let x = 0; x < 128; x++) {
      const mid = bandY(x),
        wob = Math.sin(x / 9) * 2 + Math.sin(x / 4.3) * 1,
        wide = 15 + (128 - x) * 0.05;
      n.fillStyle = '#0d1080';
      n.fillRect(x, Math.round(mid - wide + wob), 1, Math.round(wide * 2));
      n.fillStyle = '#141a94';
      n.fillRect(x, Math.round(mid - wide * 0.55 + wob * 0.6), 1, Math.round(wide * 1.05));
      n.fillStyle = '#1b23a6';
      n.fillRect(x, Math.round(mid - wide * 0.22 + wob * 0.4), 1, Math.round(wide * 0.38));
    }
    // Star dust, thickest along the middle of the band, with a little of the field's colour in it.
    const [a, b] = NEBULA[P.deco] || NEBULA.trees,
      dust = ['#ffffff', '#cfe0ff', '#8fb2ff', '#c9b6ff', mix(a, '#ffffff', 0.45), mix(b, '#ffffff', 0.5)];
    for (let i = 0; i < 520; i++) {
      const x = Math.floor(rnd() * 128),
        spread = (rnd() + rnd() + rnd() - 1.5) * 15,
        y = Math.round(bandY(x) + spread + Math.sin(x / 9) * 2);
      n.globalAlpha = Math.abs(spread) < 6 ? 0.85 : 0.5;
      n.fillStyle = dust[Math.floor(rnd() * dust.length)];
      n.fillRect(x, y, 1, 1);
    }
    n.globalAlpha = 1;
    // Faint stars all over the sky, painted once.
    for (let i = 0; i < 46; i++) {
      n.fillStyle = ['#7f86d8', '#a8b0f0', '#ffe9a0'][i % 3];
      n.fillRect(Math.floor(rnd() * 128), Math.floor(rnd() * 128), 1, 1);
    }
    // The stars that twinkle: big yellow five-pointed ones, small glints in yellow and white, kept off one another.
    const stars = [];
    for (let i = 0, tries = 0; stars.length < 26 && tries < 400; tries++, i++) {
      const big = stars.length < 9,
        x = 3 + Math.floor(rnd() * 122),
        y = 3 + Math.floor(rnd() * 122);
      if (stars.some((s) => Math.abs(s.x - x) < 9 && Math.abs(s.y - y) < 9)) continue;
      stars.push({ x, y, big, ph: rnd() * 6.3, f: 1.2 + rnd() * 2.4, white: !big && rnd() < 0.4 });
    }
    sk = { neb: neb.cv, stars };
    skies.set(fid, sk);
    return sk;
  }
  function spaceLive(c, fid, t) {
    t = sceneryTime(t);
    const sk = skyOf(fid);
    c.drawImage(sk.neb, 0, 0);
    for (const s of sk.stars) {
      const tw = Math.sin(t * s.f + s.ph);
      if (s.big) {
        // A big star dims to a small one now and then, and flashes white at its brightest.
        if (tw < -0.7) {
          c.fillStyle = '#e8c63a';
          c.fillRect(s.x - 1, s.y, 3, 1);
          c.fillRect(s.x, s.y - 1, 1, 3);
          continue;
        }
        c.fillStyle = tw > 0.85 ? '#fff6c4' : '#ffe23a';
        STAR5.forEach((row, j) => {
          for (let i = 0; i < 5; i++) if (row[i] === '#') c.fillRect(s.x - 2 + i, s.y - 2 + j, 1, 1);
        });
        c.fillStyle = '#fffbe0';
        c.fillRect(s.x, s.y, 1, 1);
        continue;
      }
      if (tw < -0.4) continue;
      c.fillStyle = s.white ? '#ffffff' : '#ffe766';
      c.fillRect(s.x, s.y, 1, 1);
      if (tw > 0.3) {
        c.globalAlpha = 0.7;
        c.fillRect(s.x - 1, s.y, 3, 1);
        c.fillRect(s.x, s.y - 1, 1, 3);
        c.globalAlpha = 1;
      }
    }
  }
  // The New Tamagotchi Planet is alive: Bandai's pictures of Tama Space give it a face that looks to the left. The
  // guide's own face, the same as the Zoom Arcade's planet: two eyes that blink, pink cheeks and a small smile; wide
  // happy eyes while the dial turns or news shows (face 3); eyes shut and a frown when a Tama has died (face 4).
  function planetFace(c, cx, cy, r, face, t) {
    const ink = '#1a1f5c',
      ew = r >= 22 ? 4 : 3, // eyes grow with the planet
      ex = [cx - Math.round(r * 0.52), cx + Math.round(r * 0.08)],
      ey = cy - Math.round(r * 0.3); // above the front of the ring
    c.fillStyle = ink;
    for (const x of ex) {
      if (face === 4) {
        c.fillRect(x, ey + 3, ew, 1);
        c.fillRect(x - 1, ey + 4, 1, 1);
        c.fillRect(x + ew, ey + 4, 1, 1);
      } else if (face === 1) {
        c.fillRect(x, ey + 3, ew, 1);
        c.fillRect(x - 1, ey + 2, 1, 1);
        c.fillRect(x + ew, ey + 2, 1, 1);
      } else if (face === 3) {
        c.fillRect(x, ey + 2, 1, 2);
        c.fillRect(x + 1, ey + 1, ew - 2, 1);
        c.fillRect(x + ew - 1, ey + 2, 1, 2);
      } else {
        c.fillRect(x, ey, ew, ew + 2);
        c.fillStyle = '#ffffff';
        c.fillRect(x + 1, ey + 1, ew - 2 > 1 ? 2 : 1, 2);
        c.fillStyle = ink;
      }
    }
    if (face !== 4) {
      c.fillStyle = 'rgba(255,120,172,.85)';
      for (const x of ex) c.fillRect(x - 2 + (x === ex[0] ? 0 : 1), ey + ew + 3, ew + 1, 2);
    }
    const mx = Math.round((ex[0] + ex[1] + ew) / 2),
      my = ey + ew + 3;
    c.fillStyle = ink;
    if (face === 4) {
      c.fillRect(mx - 1, my + 1, 3, 1);
      c.fillRect(mx - 2, my + 2, 1, 1);
      c.fillRect(mx + 2, my + 2, 1, 1);
    } else if (face === 3) {
      c.fillRect(mx - 2, my, 5, 1);
      c.fillRect(mx - 2, my + 1, 1, 1);
      c.fillRect(mx + 2, my + 1, 1, 1);
      c.fillRect(mx - 1, my + 2, 3, 1);
      c.fillStyle = '#e8456b';
      c.fillRect(mx - 1, my + 1, 3, 1);
    } else {
      c.fillRect(mx - 2, my, 1, 1);
      c.fillRect(mx - 1, my + 1, 3, 1);
      c.fillRect(mx + 2, my, 1, 1);
    }
  }


  // Neon Galaxy looks out over the three worlds from a fixed place. Their positions stay put
  // as the visitor switches. The parent draws the current world's name below the constellation.
  const galaxyWorlds = [
    { id: 'cosmic', x: 29, y: 38 },
    { id: 'newtama', x: 97, y: 38 },
    { id: 'tama', x: 63, y: 79 },
  ];
  function galaxyLive(c, current, fields, t) {
    t = sceneryTime(t);
    spaceLive(c, 'cosmic', t * 0.38);
    // Two diffuse, dotted spiral arms behind the worlds; no line suggests a required route.
    for (let arm = 0; arm < 2; arm++) {
      c.fillStyle = arm ? '#897ab5' : '#688dbe';
      for (let i = 0; i < 64; i++) {
        const a = arm * Math.PI + i * 0.065 + t * 0.035, r = 4 + i * 0.77;
        c.globalAlpha = 0.42 - i * 0.004;
        c.fillRect(Math.round(63 + Math.cos(a) * r), Math.round(49 + Math.sin(a) * r * 0.56), 1, 1);
      }
    }
    c.globalAlpha = 1;
    for (const world of galaxyWorlds) {
      const { id, x, y } = world, active = id === current, locked = !fields.includes(id) && !active;
      // Keep the edge of the selected planet distinct from its indicator. Each globe is
      // painted in its own habitat palette, and advances its surface only a few pixels per second.
      const size = active ? 1 : 0.75;
      c.save();
      c.translate(x, y);
      c.scale(size, size);
      planetLive(c, id, 0, 0, 0, t * 0.6, { plain: true });
      c.restore();
      if (locked) {
        disc(c, x, y, 13, 13, 'rgba(20,26,61,.68)');
        box(c, x + 7, y + 6, 10, 10, '#2a3059', '#a1b4d7', 2);
        c.fillStyle = '#dce5f1';
        c.fillRect(x + 10, y + 8, 4, 1);
        c.fillRect(x + 10, y + 9, 1, 2);
        c.fillRect(x + 13, y + 9, 1, 2);
        c.fillRect(x + 9, y + 11, 6, 3);
      } else if (active) {
        // Four steady, open corners remain legible against every world colour.
        c.fillStyle = '#fceab5';
        for (const dx of [-1, 1]) for (const dy of [-1, 1]) {
          c.fillRect(x + dx * 17 - (dx > 0 ? 4 : 0), y + dy * 17, 5, 1);
          c.fillRect(x + dx * 17, y + dy * 17 - (dy > 0 ? 4 : 0), 1, 5);
        }
      }
    }
    c.fillStyle = 'rgba(12,16,46,.7)';
    c.fillRect(0, 104, 128, 24);
  }

  /* ---------- Guide graphics drawn live: the Cell view ---------- */
  // One big living cell fills the screen: a soft membrane that wobbles, cytoplasm in bands, a nucleus and small
  // organelles that drift. sim.js floats the Tama's collected cells inside it. Sick, it turns grey-violet; ready
  // to evolve, its membrane glows gold.
  const CELL = { x: 64, y: 68, r: 52 };
  let cellPix = null;
  const hexRGB = (h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
  const CELL_TONES = {
    well: { out: ['#0f2c48', '#173d5e'], skin: ['#ff8fbe', '#ffd6ea'], goo: ['#86d4ec', '#9fdff2', '#b6e9f7', '#c9f0fa', '#d9f6fc'] },
    ill: { out: ['#241c3e', '#33285a'], skin: ['#b48ad0', '#e0cdee'], goo: ['#a99bc8', '#b8acd4', '#c6bcdd', '#d2cae6', '#dcd6ec'] },
    ready: { out: ['#2a2a4a', '#3a3a5e'], skin: ['#ffc83a', '#fff0a8'], goo: ['#86d4ec', '#9fdff2', '#b6e9f7', '#c9f0fa', '#d9f6fc'] },
  };
  const ORGANELLES = Array.from({ length: 8 }, (_, i) => ({ kind: i % 4, a: i * 0.79, d: 20 + ((i * 13) % 22), v: 0.05 + (i % 3) * 0.03 }));
  // The outline only moves a few pixels per second. Reuse a membrane between twelfths of
  // a second, while the nucleus, collected cells and prompts can still draw on every frame.
  const cellPalettes = Object.fromEntries(Object.entries(CELL_TONES).map(([state, tone]) => [
    state, {
      out: Array.from({ length: 8 }, (_, i) => hexRGB(mix(tone.out[0], tone.out[1], i / 7))),
      skin: tone.skin.map(hexRGB),
      goo: tone.goo.map(hexRGB),
    },
  ]));
  function cellLive(c, t, o = {}) {
    t = sceneryTime(t);
    if (!cellPix) {
      const m = mk(128, 128),
        d = new Float32Array(128 * 128),
        a = new Uint8Array(128 * 128);
      for (let y = 0; y < 128; y++)
        for (let x = 0; x < 128; x++) {
          const dx = x - CELL.x,
            dy = y - CELL.y;
          d[y * 128 + x] = Math.hypot(dx, dy);
          a[y * 128 + x] = Math.floor(((Math.atan2(dy, dx) + Math.PI) / (Math.PI * 2)) * 64) % 64;
        }
      cellPix = { m, d, a, img: m.c.createImageData(128, 128), wob: new Float32Array(64), frame: -1, state: null };
    }
    const state = o.ill ? 'ill' : o.ready ? 'ready' : 'well',
      frame = Math.floor(t * 12),
      glow = o.ready ? 0.55 + 0.35 * Math.sin(t * 3) : 0,
      { wob } = cellPix;
    if (cellPix.frame !== frame || cellPix.state !== state) {
      const { out, skin, goo } = cellPalettes[state],
        mt = frame / 12, px = cellPix.img.data;
      for (let i = 0; i < 64; i++) {
        const th = (i / 64) * Math.PI * 2;
        wob[i] = CELL.r + 1.6 * Math.sin(3 * th + mt * 0.9) + 1.1 * Math.sin(5 * th - mt * 1.3) + 0.8 * Math.sin(2 * th + mt * 0.5);
      }
      for (let p = 0, y = 0; y < 128; y++)
        for (let x = 0; x < 128; x++, p++) {
          const dist = cellPix.d[p], r = wob[cellPix.a[p]];
          let col;
          if (dist > r + 2) col = out[y >> 4];
          else if (dist > r) col = skin[0];
          else if (dist > r - 1.6) col = skin[1];
          else col = goo[Math.min(4, Math.floor((r - dist) / 8))];
          px[p * 4] = col[0];
          px[p * 4 + 1] = col[1];
          px[p * 4 + 2] = col[2];
          px[p * 4 + 3] = 255;
        }
      cellPix.m.c.putImageData(cellPix.img, 0, 0);
      cellPix.frame = frame;
      cellPix.state = state;
    }
    c.drawImage(cellPix.m.cv, 0, 0);
    if (glow) {
      c.globalAlpha = glow * 0.5;
      for (let i = 0; i < 64; i += 2) {
        const th = (i / 64) * Math.PI * 2;
        c.fillStyle = '#fff6a8';
        c.fillRect(Math.round(CELL.x + Math.cos(th) * (wob[i] + 3)), Math.round(CELL.y + Math.sin(th) * (wob[i] + 3)), 2, 2);
      }
      c.globalAlpha = 1;
    }
    // specks drifting outside the cell
    for (let i = 0; i < 18; i++) {
      const x = Math.floor((i * 37 + t * (3 + (i % 3))) % 136) - 4,
        y = Math.floor((i * 53 + Math.sin(t * 0.7 + i) * 6 + 128) % 128);
      if (Math.hypot(x - CELL.x, y - CELL.y) < CELL.r + 4) continue;
      c.fillStyle = i % 2 ? 'rgba(160,230,255,.35)' : 'rgba(255,190,225,.35)';
      c.fillRect(x, y, 1 + (i % 2), 1 + (i % 2));
    }
    // the nucleus
    // It sits in the middle, and the collected cells keep clear of it (cellSpot), so its face always shows.
    const nx = CELL.x + Math.sin(t * 0.3) * 2,
      ny = CELL.y - 1 + Math.cos(t * 0.25) * 2;
    // Pink, as the Tama's own little cell is in Bandai's captures of Tama Cell (the how-to page's TAMA CELL pictures);
    // paler and greyer while it is sick.
    disc(c, nx, ny, 15, 13, o.ill ? '#b88ab4' : '#e8679e');
    disc(c, nx, ny, 13, 11, o.ill ? '#d2acd0' : '#f79cc3');
    disc(c, nx - 4, ny - 4, 6, 4, o.ill ? '#e6cce4' : '#ffc6de');
    if (o.face) nucleusFace(c, Math.round(nx), Math.round(ny), o.face, t, o.ill);
    else disc(c, nx + 3, ny + 2, 3, 3, o.ill ? '#9a6e98' : '#d0508a');
    // organelles on slow orbits
    for (const g of ORGANELLES) {
      const a = g.a + t * g.v,
        x = Math.round(CELL.x + Math.cos(a) * g.d),
        y = Math.round(CELL.y + Math.sin(a) * g.d * 0.85),
        pulse = Math.sin(t * 1.6 + g.a) > 0.2 ? 1 : 0;
      if (g.kind === 0) {
        disc(c, x, y, 5 + pulse, 3 + pulse, '#f08a38');
        c.fillStyle = '#ffc56b';
        for (let k = -3; k <= 3; k += 2) c.fillRect(x + k, y - 1, 1, 3);
      } else if (g.kind === 1) {
        disc(c, x, y, 4 + pulse, 3 + pulse, '#3dae5b');
        disc(c, x - 1, y - 1, 2, 1, '#8fe08a');
      } else if (g.kind === 2) {
        c.fillStyle = '#ee6fb6';
        for (const [dx, dy] of [[0, 0], [2, 1], [-2, 1], [1, -2]]) c.fillRect(x + dx, y + dy, 1, 1); // prettier-ignore
      } else {
        c.globalAlpha = 0.6;
        disc(c, x, y, 4 + pulse, 4 + pulse, '#ffffff');
        c.globalAlpha = 1;
        disc(c, x - 1, y - 1, 1, 1, '#ffffff');
      }
    }
    // A restrained lens edge leaves the collected cells and their labels clear.
    c.save();
    c.strokeStyle = 'rgba(7,25,48,.35)';
    c.lineWidth = 6;
    c.strokeRect(0, 0, 128, 128);
    c.strokeStyle = 'rgba(180,230,245,.25)';
    c.lineWidth = 1;
    c.strokeRect(4, 4, 120, 120);
    c.restore();
  }
  // The middle of the cell wears a small face that follows the Tama's mood (sim.js chooses which): calm, glad,
  // asleep, or sad with a tear and three lines of gloom while germs are about. This site's own drawing.
  function nucleusFace(c, x, y, face, t, ill) {
    const ink = ill ? '#35245c' : '#3a1240',
      dots = (list, col = ink) => {
        c.fillStyle = col;
        for (const [dx, dy, w = 1, h = 1] of list) c.fillRect(x + dx, y + dy, w, h);
      },
      blink = face === 'calm' && Math.floor(t * 10) % 37 === 0;
    if (face === 'glad') {
      dots([[-7, -2], [-6, -3, 2, 1], [-4, -2], [4, -2], [5, -3, 2, 1], [7, -2]]);
      dots([[-3, 2, 7, 1], [-2, 3, 5, 2]]);
      dots([[-1, 4, 3, 1]], '#ff9ab8');
      dots([[-10, 1, 2, 2], [9, 1, 2, 2]], ill ? '#c47cb8' : '#ff5c9c');
    } else if (face === 'sad') {
      dots([[-7, -3], [-6, -2, 2, 1], [-4, -1], [7, -3], [5, -2, 2, 1], [4, -1]]);
      dots([[-2, 5], [-1, 4, 3, 1], [2, 5]]);
      dots([[6, 1, 2, 3]], '#bfeaff');
      dots([[6, 0, 1, 1]], '#ffffff');
      // gloom: three lines hang down one side of its brow
      dots([[3, -11, 1, 5], [6, -10, 1, 6], [9, -8, 1, 4]], ill ? '#5b4a8c' : '#2f86ac');
    } else if (face === 'asleep' || blink) {
      dots([[-7, -2, 3, 1], [5, -2, 3, 1], [-1, 3, 2, 1]]);
    } else {
      dots([[-6, -3, 2, 3], [5, -3, 2, 3]]);
      dots([[-6, -3]], '#ffffff');
      dots([[5, -3]], '#ffffff');
      dots([[-2, 3], [-1, 4, 3, 1], [2, 3]]);
    }
  }
  // Where the n-th of `count` collected cells floats inside the big cell: a sunflower spiral that turns slowly.
  function cellSpot(i, count, t) {
    t = sceneryTime(t);
    const rr = 23 + 18 * Math.sqrt((i + 0.5) / Math.max(1, count)),
      a = i * 2.39996 + t * 0.06;
    return [Math.round(CELL.x + Math.cos(a) * rr + Math.sin(t * 0.8 + i) * 1.5), Math.round(CELL.y - 2 + Math.sin(a) * rr * 0.86 + Math.cos(t * 0.7 + i * 1.3) * 1.5)];
  }
  // A soft bubble behind a collected cell, so it reads against the cytoplasm.
  function cellBubble(c, x, y) {
    disc(c, x, y + 1, 10, 10, 'rgba(54,116,147,.22)');
    disc(c, x, y, 10, 10, 'rgba(247,255,255,.48)');
    disc(c, x - 4, y - 6, 3, 1, 'rgba(255,255,255,.78)');
  }

  /* ---------- Drawn live: water over the field, bath foam, dust ---------- */
  // Clean Poop in guide graphics: a sheet of water rolls across the field from the right, a line of foam at its
  // front. `x` is where the front has reached on the screen. This site's own picture of "flushing it with water".
  function washLive(c, x, t) {
    t = sceneryTime(t);
    for (let y = 0; y < 128; y += 2) {
      const front = Math.round(x + Math.sin(y * 0.2 + t * 7) * 2 + Math.sin(y * 0.063 - t * 2.6) * 3),
        row = y >> 1;
      // spray thrown ahead of the front
      if (hash(row, Math.floor(t * 9)) > 0.86) {
        c.fillStyle = '#eafaff';
        c.fillRect(front - 3 - Math.floor(hash(row, 3) * 5), y, 2, 1);
      }
      c.fillStyle = '#ffffff';
      c.fillRect(front, y, 3, 2);
      c.fillStyle = '#d4f2ff';
      c.fillRect(front + 3, y, 2, 2);
      c.fillStyle = 'rgba(92,178,232,.86)';
      c.fillRect(front + 5, y, 9, 2);
      c.fillStyle = 'rgba(126,200,242,.66)';
      c.fillRect(front + 14, y, 8, 2);
      // the water thins out behind into ripples that trail off
      for (let k = 0; k < 3; k++) {
        const far = 22 + k * 9 + Math.floor(hash(row, 11 + k) * 6),
          len = 7 - k * 2 + Math.floor(hash(row, 21 + k) * 3);
        if ((row + k * 2 + Math.floor(t * 3)) % 3 === 0) continue;
        c.fillStyle = 'rgba(176,226,250,' + (0.6 - k * 0.17) + ')';
        c.fillRect(front + far, y, len, 2);
      }
      // light running down the sheet
      if ((row + Math.floor(t * 10)) % 9 === 0) {
        c.fillStyle = 'rgba(255,255,255,.8)';
        c.fillRect(front + 8, y, 2, 2);
        c.fillRect(front + 16, y + 2, 1, 2);
      }
    }
  }
  // A puff of soap foam, r pixels across its middle.
  function foamPuff(c, x, y, r) {
    const lobes = [[0, 0, 1], [-0.72, 0.28, 0.62], [0.74, 0.22, 0.66], [0.12, -0.52, 0.6]];
    for (const [dx, dy, k] of lobes) disc(c, x + dx * r, y + dy * r + 1, r * k + 1, r * k * 0.85 + 1, '#8fc0de');
    for (const [dx, dy, k] of lobes) disc(c, x + dx * r, y + dy * r, r * k, r * k * 0.85, '#ffffff');
    disc(c, x + r * 0.25, y + r * 0.35, r * 0.5, r * 0.22, '#dcf0fa');
    c.fillStyle = '#ffffff';
    c.fillRect(Math.round(x + r * 1.25), Math.round(y - r * 0.7), 2, 2);
  }
  // A puff of dust on a Tama that needs a wash.
  function dustPuff(c, x, y, r) {
    disc(c, x, y, r, r * 0.82, 'rgba(176,164,134,.5)');
    disc(c, x - r * 0.3, y - r * 0.22, r * 0.62, r * 0.5, 'rgba(214,204,178,.55)');
    disc(c, x + r * 0.42, y + r * 0.3, r * 0.36, r * 0.3, 'rgba(150,138,112,.4)');
  }

  /* ---------- Guide graphics drawn live: life in the Field and Tama views ---------- */
  // Small moving things over the painted scenes, by kind of field and time of day: clouds that drift, birds,
  // butterflies, petals and leaves, snow, bubbles and fish under the sea, glints on the water, sparkles in space,
  // stars that twinkle and fireflies at night, rain on a gloomy day, cloud shadows over the field. Every one is
  // worked out from the time alone, so nothing has to be kept from frame to frame.
  const hash = (i, k) => {
    const v = Math.sin(i * 12.9898 + k * 78.233) * 43758.5453;
    return v - Math.floor(v);
  };
  const wrapX = (x, span) => ((x % span) + span) % span;
  // o: { view: 'tama' | 'field', layer: 'back' | 'front', tod: 0 day, 1 evening, 2 night, hz: the horizon (Tama view), gloom }
  function ambient(c, fid, t, o) {
    t = sceneryTime(t);
    const W = o.w || 128, // the screen's width: 128 on the shells, 160 in My Lab
      d = (SCENES[fid] || SCENES.land).deco,
      tama = o.view === 'tama',
      back = o.layer === 'back',
      hz = o.hz || 60,
      night = o.tod === 2,
      dusk = o.tod === 1,
      green = d === 'trees' || d === 'town' || d === 'pines' || d === 'palms';
    const px = (x, y, col, w = 1, h = 1) => {
      c.fillStyle = col;
      c.fillRect(Math.round(x), Math.round(y), w, h);
    };
    if (back) {
      if (tama && W === 128) {
        const x = landmarkX(fid, W), y = hz + 6;
        if (fid === 'land') millWheel(c, x - 2, y - 8, t * 0.58, dusk, night);
        if (fid === 'forest' || fid === 'sky') {
          const base = fid === 'forest' ? -11 : -16, length = fid === 'forest' ? 8 : 12;
          px(x + (fid === 'forest' ? -1 : 4), y + base + Math.floor(t * 6) % length,
            night ? '#869bb4' : dusk ? '#e3dbbd' : '#f5ffff', 1, 2);
        }
        if (fid === 'tropical' || fid === 'newtama') {
          const phase = t * 1.2, light = night ? '#8496ad' : dusk ? '#eadbb5' : '#d8efeb';
          for (let i = 0; i < 3; i++) px(x - 9 + i * 7 + Math.sin(phase + i) * 2, y + (i % 2) - 1, light, 3, 1);
        }
      }
      if (tama && d !== 'sea' && d !== 'craters') {
        // clouds drifting across the sky, the near ones faster
        for (let i = 0; i < 3; i++) {
          const sp = 2 + i * 1.6,
            x = wrapX(hash(i, 1) * (W + 72) - t * sp, W + 72) - 36,
            y = 6 + hash(i, 2) * Math.max(4, hz - 26);
          puff(c, x, y, 7 + i * 2, night ? 'rgba(120,130,190,.35)' : dusk ? 'rgba(255,214,196,.8)' : d === 'clouds' ? 'rgba(255,246,251,.95)' : 'rgba(255,255,255,.85)');
        }
      }
      if (tama && night && d !== 'sea') {
        // stars that twinkle over the night sky
        for (let i = 0; i < 22; i++) {
          if (Math.sin(t * (1.5 + hash(i, 3) * 3) + i) < -0.2) continue;
          px(hash(i, 4) * W, 2 + hash(i, 5) * Math.max(4, hz - 12), ['#ffffff', '#fff3b0', '#b7dcff'][i % 3]);
        }
        if (d === 'peaks')
          // the northern lights
          for (let x = 0; x < W; x++) {
            const y = 10 + Math.sin(x / 13 + t * 0.6) * 5 + Math.sin(x / 5 - t) * 1.5;
            const height = 4 + Math.round(3 * Math.sin(x / 19 + t * 0.4));
            c.fillStyle = 'rgba(179,168,243,.10)';
            c.fillRect(x, Math.round(y) - 3, 1, height + 3);
            c.fillStyle = 'rgba(150,232,206,.20)';
            c.fillRect(x, Math.round(y), 1, height);
            c.fillStyle = 'rgba(170,246,218,.23)';
            c.fillRect(x, Math.round(y) + height - 1, 1, 1);
          }
      }
      if (tama && !night && (green || d === 'clouds')) {
        // now and then two birds fly over
        const cyc = 15,
          ph = (t % cyc) / 5;
        if (ph < 1) {
          const k = Math.floor(t / cyc);
          for (let b = 0; b < 2; b++) {
            const x = W + 8 - ph * (W + 32) + b * 9,
              y = 8 + hash(k, 6) * Math.max(4, hz - 30) + b * 4 + Math.sin(ph * 12 + b) * 1.5,
              up = Math.floor(t * 8 + b) % 2;
            const ink = dusk ? '#5a3a5a' : '#3a4a7a';
            px(x - 2, y - up, ink);
            px(x - 1, y + 1 - up, ink);
            px(x, y + 1, ink);
            px(x + 1, y + 1 - up, ink);
            px(x + 2, y - up, ink);
          }
        }
      }
      if (d === 'sea' && tama) {
        // light moving through the water, and little fish swimming past
        c.fillStyle = 'rgba(255,255,255,.07)';
        for (let i = 0; i < 4; i++) {
          const x0 = wrapX(i * 44 + t * 5, W + 48) - 40;
          for (let y = 0; y < hz; y += 2) c.fillRect(Math.round(x0 + y * 0.45), y, 6 + (y >> 4), 2);
        }
        for (let i = 0; i < 3; i++) {
          const dir = i % 2 ? 1 : -1,
            sp = 7 + i * 3,
            x = dir > 0 ? wrapX(t * sp + i * 60, W + 52) - 26 : W + 26 - wrapX(t * sp + i * 60, W + 52),
            y = 14 + hash(i, 7) * Math.max(6, hz - 24) + Math.sin(t * 2 + i) * 2,
            col = ['#ffb86a', '#ff8fbe', '#ffe07a'][i];
          disc(c, x, y, 3, 2, col);
          px(x - dir * 4, y - 1, col, 1, 3); // the tail
          px(x + dir * 1.5, y - 1, '#1c2a4a');
        }
      }
      if (d === 'palms' && tama) {
        // glints on the sea along the horizon
        for (let i = 0; i < 10; i++) if (Math.sin(t * 3 + i * 1.7) > 0.6) px(hash(i, 8) * (W - 2), hz - 11 + hash(i, 9) * 9, '#ffffff', 2, 1);
      }
      if (d === 'craters' && tama) {
        for (let i = 0; i < 16; i++) if (Math.sin(t * 2 + i * 2.1) > -0.3) px(hash(i, 10) * W, 2 + hash(i, 11) * Math.max(4, hz - 6), ['#ffffff', '#ffe07a', '#9dd2ff', '#ff9ad0'][i % 4]);
        const ph = (t % 19) / 3;
        if (ph < 1) {
          // a comet
          const x = W + 12 - ph * (W + 42),
            y = 6 + ph * 18;
          for (let k = 0; k < 9; k++) px(x + k * 2, y - k * 0.6, k < 2 ? '#ffffff' : 'rgba(157,210,255,' + (0.6 - k * 0.06) + ')', 2, 1);
        }
      }
      if (!tama && !night && (green || d === 'peaks' || d === 'clouds')) {
        // shadows of clouds sliding over the field
        for (let i = 0; i < 2; i++) {
          const x = wrapX(hash(i, 12) * (W + 132) + t * (3 + i), W + 132) - 66,
            y = wrapX(hash(i, 13) * 200 + t * (1.2 + i * 0.5), 200) - 36;
          // three nested shapes at a low strength, so the edge fades
          c.globalAlpha = 0.03;
          for (const k of [1, 0.8, 0.6]) {
            disc(c, x, y, 30 * k, 16 * k, '#1c2a4a');
            disc(c, x + 18, y + 5, 18 * k, 10 * k, '#1c2a4a');
          }
          c.globalAlpha = 1;
        }
      }
      return;
    }
    /* the front layer */
    const top = tama ? hz - 6 : 0;
    if (!night && (green || d === 'clouds')) {
      // butterflies
      for (let i = 0; i < 2; i++) {
        const x = 20 + wrapX(hash(i, 14) * (W - 40) + Math.sin(t * 0.37 + i * 2) * 40 + t * (i ? 3 : -2), W - 28),
          y = (tama ? top + 6 : 14) + hash(i, 15) * (tama ? 128 - top - 30 : 96) + Math.sin(t * 1.3 + i * 3) * 6,
          flap = Math.floor(t * 9 + i) % 2,
          col = ['#ffffff', '#ffe07a', '#ffb1dc'][(i + (d === 'pines' ? 1 : 0)) % 3];
        // two wings each side of a dark body; open, then folded
        px(x - (flap ? 3 : 1), y - (flap ? 1 : 0), col, flap ? 3 : 1, flap ? 2 : 3);
        px(x + 1, y - (flap ? 1 : 0), col, flap ? 3 : 1, flap ? 2 : 3);
        px(x - (flap ? 2 : 1), y + 1, col, flap ? 2 : 1, 1);
        px(x + 1, y + 1, col, flap ? 2 : 1, 1);
        px(x, y - 1, '#3a2a4a', 1, 3);
      }
    }
    if (night && (green || d === 'clouds' || d === 'peaks')) {
      // fireflies
      for (let i = 0; i < 7; i++) {
        const glow = Math.sin(t * (1.2 + hash(i, 16)) + i * 2.4);
        if (glow < 0) continue;
        const x = wrapX(hash(i, 17) * W + Math.sin(t * 0.4 + i) * 14, W),
          y = (tama ? top + 4 : 6) + hash(i, 18) * (tama ? 128 - top - 14 : 112) + Math.cos(t * 0.5 + i) * 6;
        c.globalAlpha = glow * 0.45;
        px(x - 1, y - 1, '#e8ff8a', 3, 3);
        c.globalAlpha = 1;
        px(x, y, '#fbffd0');
      }
    }
    if (d === 'pines' || ((d === 'trees' || d === 'town') && !night)) {
      // leaves (the forest) or petals drifting down
      const n = d === 'pines' ? 5 : 3;
      for (let i = 0; i < n; i++) {
        const fall = 9 + hash(i, 19) * 6,
          y = wrapX(hash(i, 20) * 150 + t * fall, 150) - 10,
          x = wrapX(hash(i, 21) * W + Math.sin(t * 1.4 + i) * 8 + y * 0.3, W),
          col = d === 'pines' ? ['#f2a03a', '#e8705f', '#8fd08a'][i % 3] : ['#ffd0e4', '#ffffff', '#ffe9f2'][i % 3];
        px(x, y, col, 2, 1);
        px(x + (Math.sin(t * 3 + i) > 0 ? 1 : 0), y + 1, col);
      }
    }
    if (d === 'peaks') {
      // snow
      for (let i = 0; i < 18; i++) {
        const y = wrapX(hash(i, 22) * 140 + t * (10 + hash(i, 23) * 8), 140) - 6,
          x = wrapX(hash(i, 24) * W + Math.sin(t + i) * 5, W);
        px(x, y, '#ffffff', i % 3 ? 1 : 2, i % 3 ? 1 : 2);
      }
    }
    if (d === 'sea') {
      // bubbles rising
      for (let i = 0; i < 7; i++) {
        const y = 128 - wrapX(hash(i, 25) * 150 + t * (12 + hash(i, 26) * 8), 150),
          x = hash(i, 27) * (W - 4) + Math.sin(t * 2 + i) * 2,
          r = 1 + (i % 2);
        c.globalAlpha = 0.7;
        disc(c, x, y, r + 0.5, r + 0.5, '#e8f8ff');
        c.globalAlpha = 1;
        px(x - r * 0.5, y - r * 0.5, '#ffffff');
      }
    }
    if (d === 'craters') {
      // sparkles rising from the ground
      for (let i = 0; i < 8; i++) {
        const y = 128 - wrapX(hash(i, 28) * 140 + t * 9, 140),
          x = hash(i, 29) * (W - 2) + Math.sin(t + i) * 3;
        if (Math.sin(t * 4 + i) > 0) px(x, y, ['#ff9ad0', '#b8fff4', '#ffe07a'][i % 3]);
      }
    }
    if (o.gloom && d !== 'sea' && d !== 'craters') {
      // a light rain
      c.fillStyle = 'rgba(190,220,255,.55)';
      for (let i = 0; i < 26; i++) {
        const y = wrapX(hash(i, 30) * 140 + t * 90, 140) - 8,
          x = wrapX(hash(i, 31) * (W + 12) - y * 0.25, W + 12) - 6;
        c.fillRect(Math.round(x), Math.round(y), 1, 4);
      }
    }
  }

  /* ---------- Sprites ---------- */
  // A sprite is { src, w, h, n, cols }. Device sprites arrive a moment after they are first asked for;
  // until then (and for anything a pack lacks) the painted version stands in.
  const PENDING = { src: null, w: 1, h: 1, n: 1, cols: 1, pending: true };
  function wrap(e, w, h, n, fallback) {
    if (e.ok) return e.spr || (e.spr = { src: e.img, w, h, n, cols: Math.max(1, Math.round(e.img.naturalWidth / w)) });
    // Still arriving from storage: show nothing for a moment rather than flash the painted stand-in.
    return e.miss ? fallback() : Object.assign({}, PENDING, { w, h, n });
  }
  // The part of a sprite's first frame that is actually painted: { x, y, w, h }.
  function inkBox(s) {
    if (s.ink) return s.ink;
    const m = mk(s.w, s.h);
    m.c.drawImage(s.src, 0, 0, s.w, s.h, 0, 0, s.w, s.h);
    let x0 = s.w,
      y0 = s.h,
      x1 = -1,
      y1 = -1;
    try {
      const d = m.c.getImageData(0, 0, s.w, s.h).data;
      for (let y = 0; y < s.h; y++)
        for (let x = 0; x < s.w; x++)
          if (d[(y * s.w + x) * 4 + 3] > 8) {
            if (x < x0) x0 = x;
            if (x > x1) x1 = x;
            if (y < y0) y0 = y;
            if (y > y1) y1 = y;
          }
    } catch {
      x1 = -1;
    }
    s.ink = x1 < 0 ? { x: 0, y: 0, w: s.w, h: s.h } : { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 };
    return s.ink;
  }
  function role(fw, name, pal = 0) {
    const g = (SIM_DATA.fw[fw].g || {})[name] || SIM_DATA.geom[name] || [16, 16, 1],
      id = SIM_DATA.fw[fw].roles[name];
    const fb = () => lite(name, g[0], g[1], g[2], pal);
    if (id === undefined || !has(fw)) return fb();
    return wrap(load(fw, 'main', id, pal), g[0], g[1], g[2], fb);
  }
  function byId(fw, id, w, h, n, fb, pal = 0, pack = 'main') {
    if (id === null || id === undefined || !has(fw)) return fb();
    return wrap(load(fw, pack, id, pal), w, h, n, fb);
  }
  const fieldOf = (fw, fid) => (SIM_DATA.fw[fw].fields || {})[fid] || {};
  // Which of the nine planet pictures a planet level shows.
  const planetStage = (level) => [0, 0, 1, 1, 2, 3, 4, 5, 6, 7, 8][Math.max(0, Math.min(10, level))];
  // Guide symbols are named for the category a player is reading in the food guide.
  // The same slot means different foods on different worlds, e.g. Carrot on Land and Corn in Sky.
  const fieldMarks = { land: 'leaf', water: 'drop', sky: 'cloud', forest: 'pine', tropical: 'palm', ice: 'snow', cosmic: 'spire', newtama: 'world', tama: 'town' };
  const foodMarks = {
    Meat: 'cutlet', Carrot: 'carrot', Worm: 'worm', Seafood: 'shell', Seaweed: 'kelp', 'Shrimp / Plankton': 'shrimp',
    Chicken: 'drumstick', Corn: 'corn', 'Syrup / Honey': 'drop', 'Peking Meat': 'cutlet', 'Bamboo Grass': 'leaf', Pomegranate: 'berries',
    'Tropical Meat': 'cutlet', 'Tropical Fruit': 'berries', 'Tropical Critter': 'critter',
    'Frozen Meat': 'cutlet', 'Frozen Berry': 'berries', 'Frozen Seafood': 'fish',
    Sparkle: 'sparkle', Squiggle: 'squiggle', Whirly: 'spiral', 'Land Food': 'leaf', 'Water Food': 'drop', 'Sky Food': 'cloud',
    Curl: 'spiral', Sparkl: 'sparkle', Fluffy: 'fluff',
  };
  const field = {
    // Tama view: variant 0-5 = day wide, day close, evening wide, evening close, night wide, night close.
    bg: (fw, fid, variant, morning = false) => byId(fw, (fieldOf(fw, fid).bg || [])[variant], 128, 128, 1, () => liteScene(fid, variant % 2 ? 'near' : 'far', morning && variant < 2 ? variant + 6 : variant, 128, 128)),
    // Field view: variant 0-6 = clear day, cloudy, bright, gloomy, sunset, night, cloudy night. An expanded field
    // (eight Tamas) uses the pack's wide picture where the collection has one.
    map: (fw, fid, variant, morning = false, expanded = false) => {
      const f = fieldOf(fw, fid);
      const regular = () => byId(fw, f.map?.[variant], 512, 512, 1, () => liteScene(fid, 'map', morning && (variant === 0 || variant === 2) ? 7 : variant, 512, 512));
      return expanded && f.wide ? byId(fw, f.wide[variant], 512, 256, 1, regular) : regular();
    },
    hunt: (fw, fid, i) => byId(fw, (fieldOf(fw, fid).hunt || [])[i], 128, 128, 1, () => liteScene(fid, 'far', 0, 128, 128)),
    egg: (fw, fid) => byId(fw, fieldOf(fw, fid).egg, 32, 32, 2, () => eggArt(fid)),
    hatch: (fw, fid) => byId(fw, fieldOf(fw, fid).hatch, 64, 64, 3, () => null),
    cell: (fw, fid) =>
      byId(fw, fieldOf(fw, fid).cell, 16, 16, 2, () =>
        liteIcon(fieldMarks[fid] || 'dot', 16, 16, 2, {
          g: (FIELD_TONES[fid] || FIELD_TONES.land)[3],
          G: (FIELD_TONES[fid] || FIELD_TONES.land)[1],
        }),
      ),
    foodCell: (fw, fid, i) => byId(fw, (fieldOf(fw, fid).fc || [])[i], 16, 16, 2, () => {
      const category = FOOD_CELLS[fid]?.[i]?.cell;
      return liteIcon(foodMarks[category] || 'dot', 16, 16, 2, category === 'Syrup / Honey' ? { b: '#bd7a29', B: '#f4c45d' } : null);
    }),
    // Walking and Shirotamas: part 0 the floor, 1 an obstacle, 2 a ghost, 3 the treasure.
    walk: (fw, fid, part) => {
      const [w, h] = [
        [128, 128],
        [64, 64],
        [32, 32],
        [32, 32],
      ][part];
      return byId(fw, (fieldOf(fw, fid).walk || [])[part], w, h, 1, () =>
        part === 0 ? liteScene(fid, 'near', 1, 128, 128) : part === 1 ? lite('walkblock@' + fid, 64, 64, 1) : lite(part === 2 ? 'walkghost' : 'walkchest', 32, 32, 1),
      );
    },
    planet: (fw, fid, level) => {
      const stage = planetStage(level),
        list = fieldOf(fw, fid).planet,
        own = () => lite('p' + stage + '@' + fid, 64, 64, 5); // guide graphics: the planet in the field's colours
      return byId(fw, list ? list[stage] : SIM_DATA.fw[fw].roles['p' + stage], 64, 64, 5, own);
    },
  };
  // Food: the device's three-frame sprite (whole, bitten, crumbs) when a pack has it, else the guide's own picture.
  const sitePics = new Map();
  function sitePic(src) {
    let e = sitePics.get(src);
    if (!e) {
      e = { img: new Image(), ok: false };
      e.img.onload = () => (e.ok = true);
      e.img.src = src;
      sitePics.set(src, e);
    }
    return e;
  }
  function food(fw, key) {
    const id = (SIM_DATA.fw[fw].foods || {})[key];
    return byId(fw, id, 32, 32, 3, () => {
      const e = sitePic('art/foods/' + key + '.png');
      return e.ok ? { src: e.img, w: e.img.naturalWidth, h: e.img.naturalHeight, n: 1, cols: 1, lite: true } : lite('milk', 32, 32, 3);
    });
  }
  const LAB_THUMBS = ['land', 'water', 'sky', 'forest', 'tropical', 'ice', 'cosmic', 'newtama', 'tama'];
  const lab = {
    mat: (i = 0) => byId('mylab', (SIM_DATA.fw.mylab.mats || [])[i % 30], 16, 16, 1, () => lite('lab_mat', 32, 32, 6, i % 6)),
    potion: (i = 0) => byId('mylab', (SIM_DATA.fw.mylab.potions || [])[i % 5], 32, 64, 1, () => lite('lab_potion', 24, 24, 5, i % 5)),
    thumb: () => role('mylab', 'l_fthumb'),
    thumbFrame: (fid) => Math.max(0, LAB_THUMBS.indexOf(fid)),
  };

  /* ---------- RGB565 body-only Be Juice palette dyeing (works in every browser, including iOS Safari) ---------- */
  // Quantizes recolored body pixels to 16-bit RGB565 (as in tools/sim-data/chars2.py q565), keeping dark outlines
  // and white catchlights crisp while leaving character eyes and mouth sheets untouched.
  const dyedWeak = new WeakMap();
  const NAMED_DYES = { 350: 350, 220: 218, 120: 125, 320: 332, 195: 196, 270: 272, 30: 28 };
  const WHITE_DYE = 360; // White Slushy: the body turns white, with its shading kept as pale grey
  const clamp01 = (v, lo = 0, hi = 1) => (v < lo ? lo : v > hi ? hi : v);
  // Guide graphics: a copy of a character's portrait with its eyes shut, for sleep and blinks. The eyes are the
  // highest pair of small dark marks of about the same size, side by side and wholly inside the body; each is painted
  // over with the colour round it and a closed-eye curve drawn where it was. A portrait where no such pair is found
  // (very large or shining eyes) stays as it is. Made once per portrait.
  const shutWeak = new WeakMap();
  function shutEyes(img) {
    if (!img) return img;
    let out = shutWeak.get(img);
    if (out) return out;
    const w = img.naturalWidth || img.width,
      h = img.naturalHeight || img.height;
    if (!w || !h) return img;
    out = img;
    try {
      const m = mk(w, h);
      m.c.drawImage(img, 0, 0);
      const data = m.c.getImageData(0, 0, w, h),
        d = data.data,
        at = (x, y) => (y * w + x) * 4,
        opaque = (x, y) => x >= 0 && y >= 0 && x < w && y < h && d[at(x, y) + 3] > 128,
        lum = (i) => 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2],
        dark = (x, y) => opaque(x, y) && lum(at(x, y)) < 80;
      let bx0 = w,
        by0 = h,
        bx1 = -1,
        by1 = -1;
      for (let y = 0; y < h; y++)
        for (let x = 0; x < w; x++)
          if (opaque(x, y)) ((bx0 = Math.min(bx0, x)), (bx1 = Math.max(bx1, x)), (by0 = Math.min(by0, y)), (by1 = Math.max(by1, y)));
      // The dark marks, each a connected patch of ink.
      const seen = new Uint8Array(w * h),
        base = [],
        most = (bx1 - bx0 + 1) * (by1 - by0 + 1) * 0.06;
      for (let y = 0; y < h; y++)
        for (let x = 0; x < w; x++) {
          if (seen[y * w + x] || !dark(x, y)) continue;
          const px = [],
            stack = [[x, y]];
          seen[y * w + x] = 1;
          while (stack.length) {
            const [a, b] = stack.pop();
            px.push([a, b]);
            for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
              const nx = a + dx,
                ny = b + dy;
              if (nx < 0 || ny < 0 || nx >= w || ny >= h || seen[ny * w + nx] || !dark(nx, ny)) continue;
              seen[ny * w + nx] = 1;
              stack.push([nx, ny]);
            }
          }
          const xs = px.map((p) => p[0]),
            ys = px.map((p) => p[1]);
          base.push({ px, x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys) });
        }
      // An eye can be drawn in more than one patch (an outline round a white eye, a pupil apart from it, an edge
      // beyond its shine). Each try joins patches up to gap pixels apart, while the eye they make stays small; the
      // first try that finds a pair of eyes is used.
      const MAXW = 13,
        MAXH = 12;
      let pair = null;
      for (const gap of [0, 2, 3]) {
        const parts = base.map((p) => ({ ...p })),
          marks = [];
        let joined = true;
        while (joined) {
          joined = false;
          for (let i = 0; i < parts.length && !joined; i++)
            for (let j = i + 1; j < parts.length; j++) {
              const p = parts[i],
                q = parts[j];
              if (p.x0 - q.x1 > gap || q.x0 - p.x1 > gap || p.y0 - q.y1 > gap || q.y0 - p.y1 > gap) continue;
              const x0 = Math.min(p.x0, q.x0), x1 = Math.max(p.x1, q.x1), y0 = Math.min(p.y0, q.y0), y1 = Math.max(p.y1, q.y1); // prettier-ignore
              if (x1 - x0 >= MAXW || y1 - y0 >= MAXH) continue;
              parts[i] = { px: p.px.concat(q.px), x0, x1, y0, y1 };
              parts.splice(j, 1);
              joined = true;
              break;
            }
        }
        for (const part of parts) {
          const { px, x0, x1, y0, y1 } = part;
          if (x1 - x0 >= MAXW || y1 - y0 >= MAXH) continue;
          // The white of the eye and its shine (light pixels with the eye's ink on all four sides) belong to it.
          const mine = new Set(px.map(([a, b]) => b * w + a));
          for (let yy = y0 + 1; yy < y1; yy++)
            for (let xx = x0 + 1; xx < x1; xx++) {
              if (mine.has(yy * w + xx) || !opaque(xx, yy)) continue;
              let l = false, r = false, u = false, dn = false; // prettier-ignore
              for (let k = x0; k < xx; k++) l = l || mine.has(yy * w + k);
              for (let k = xx + 1; k <= x1; k++) r = r || mine.has(yy * w + k);
              for (let k = y0; k < yy; k++) u = u || mine.has(k * w + xx);
              for (let k = yy + 1; k <= y1; k++) dn = dn || mine.has(k * w + xx);
              if (l && r && u && dn) px.push([xx, yy]);
            }
          if (px.length < 2 || px.length > most) continue;
          let inside = true;
          for (let yy = y0 - 2; yy <= y1 + 2 && inside; yy++) for (let xx = x0 - 2; xx <= x1 + 2; xx++) if (!opaque(xx, yy)) ((inside = false), 0);
          if (!inside) continue;
          // An eye on the body stands clear of other dark ink.
          let near = 0;
          for (let yy = y0 - 2; yy <= y1 + 2; yy++) for (let xx = x0 - 2; xx <= x1 + 2; xx++) if (dark(xx, yy) && !mine.has(yy * w + xx)) near++;
          if (near <= 1) marks.push({ px, x0, x1, y0, y1, cy: (y0 + y1) / 2, cx: (x0 + x1) / 2 });
        }
        for (let i = 0; i < marks.length; i++)
          for (let j = i + 1; j < marks.length; j++) {
            const a = marks[i],
              b = marks[j];
            if (Math.abs(a.cy - b.cy) > 2 || Math.abs(a.cx - b.cx) < 4) continue;
            if (Math.abs(a.px.length - b.px.length) > Math.max(a.px.length, b.px.length) * 0.6) continue;
            if ((a.cy + b.cy) / 2 > by0 + (by1 - by0) * (gap ? 0.62 : 0.7)) continue;
            // Eyes found by joining patches must also match in shape.
            if (gap && (Math.abs(a.x1 - a.x0 - (b.x1 - b.x0)) > 2 || Math.abs(a.y1 - a.y0 - (b.y1 - b.y0)) > 2)) continue;
            if (!pair || a.cy + b.cy < pair[0].cy + pair[1].cy) pair = [a, b];
          }
        if (pair) break;
      }
      if (pair) {
        for (const e of pair) {
          const own = new Set(e.px.map(([x, y]) => y * w + x)),
            sum = [0, 0, 0],
            n = [0];
          for (let y = e.y0 - 1; y <= e.y1 + 1; y++)
            for (let x = e.x0 - 1; x <= e.x1 + 1; x++) {
              if (own.has(y * w + x) || !opaque(x, y) || dark(x, y)) continue;
              const i = at(x, y);
              ((sum[0] += d[i]), (sum[1] += d[i + 1]), (sum[2] += d[i + 2]), n[0]++);
            }
          const fill = n[0] ? sum.map((v) => Math.round(v / n[0])) : [255, 255, 255];
          for (const [x, y] of e.px) {
            const i = at(x, y);
            ((d[i] = fill[0]), (d[i + 1] = fill[1]), (d[i + 2] = fill[2]), (d[i + 3] = 255));
          }
          const my = Math.round(e.cy) + 1,
            wide = e.x1 - e.x0 + 1;
          // A shut eye: a line across, its ends turned up (a gentle curve on a large eye).
          const mid = (e.x0 + e.x1) / 2,
            half = Math.max(1, wide / 2);
          for (let x = e.x0; x <= e.x1; x++) {
            const lift = wide >= 7 ? Math.round(2 * ((x - mid) / half) ** 2) : wide >= 3 && (x === e.x0 || x === e.x1) ? 1 : 0;
            for (let t = 0; t < (wide >= 7 ? 2 : 1); t++) {
              const i = at(x, my - lift + t);
              ((d[i] = 28), (d[i + 1] = 42), (d[i + 2] = 106), (d[i + 3] = 255));
            }
          }
        }
        m.c.putImageData(data, 0, 0);
        out = m.cv;
      }
    } catch (err) {
      out = img;
    }
    shutWeak.set(img, out);
    return out;
  }
  function dyeSource(src, hue = 0, pastel = false) {
    if (!src || (!hue && !pastel)) return src;
    const w = src.naturalWidth || src.width,
      h = src.naturalHeight || src.height;
    if (!w || !h) return src;
    let map = dyedWeak.get(src);
    if (!map) dyedWeak.set(src, (map = new Map()));
    const key = (hue | 0) + (pastel ? ':p' : ':v');
    let out = map.get(key);
    if (out) return out;
    const m = mk(w, h);
    m.c.drawImage(src, 0, 0);
    const img = m.c.getImageData(0, 0, w, h),
      d = img.data,
      target = NAMED_DYES[hue];
    let sinSum = 0,
      cosSum = 0;
    for (let i = 0; i < d.length; i += 16) {
      if (d[i + 3] < 32) continue;
      const r = d[i], g = d[i + 1], b = d[i + 2], mx = Math.max(r, g, b), mn = Math.min(r, g, b), c = mx - mn;
      if (mx < 76 || c < 26) continue;
      let hh = mx === r ? ((g - b) / c) % 6 : mx === g ? (b - r) / c + 2 : (r - g) / c + 4;
      hh = (hh * 60 + 360) % 360;
      const rad = (hh * Math.PI) / 180;
      sinSum += Math.sin(rad) * c;
      cosSum += Math.cos(rad) * c;
    }
    const baseHue = sinSum || cosSum ? ((Math.atan2(sinSum, cosSum) * 180) / Math.PI + 360) % 360 : 0;
    for (let i = 0; i < d.length; i += 4) {
      if (d[i + 3] < 10) continue;
      const r0 = d[i], g0 = d[i + 1], b0 = d[i + 2],
        mx = Math.max(r0, g0, b0), mn = Math.min(r0, g0, b0), chr = mx - mn;
      if ((mx < 78 && chr < 44) || (mn > 240 && chr < 14)) continue;
      const rn = r0 / 255, gn = g0 / 255, bn = b0 / 255,
        lMax = mx / 255, lMin = mn / 255,
        lit0 = (lMax + lMin) / 2,
        dlt = lMax - lMin;
      let hh = 0,
        sat = dlt === 0 ? 0 : dlt / (1 - Math.abs(2 * lit0 - 1));
      if (dlt > 0) {
        hh = lMax === rn ? ((gn - bn) / dlt) % 6 : lMax === gn ? (bn - rn) / dlt + 2 : (rn - gn) / dlt + 4;
        hh = (hh * 60 + 360) % 360;
      }
      let lit = lit0;
      if (hue === WHITE_DYE) {
        sat = clamp01(sat * 0.12, 0, 0.08);
        lit = clamp01(lit + (0.95 - lit) * 0.64, 0.5, 0.97);
      } else if (target !== undefined) {
        hh = sat < 0.14 ? target : (target + clamp01((((hh - baseHue + 540) % 360) - 180) * 0.35, -28, 28) + 360) % 360;
        sat = pastel ? clamp01(Math.max(sat * 0.62, 0.42), 0.32, 0.62) : clamp01(Math.max(sat * 0.95, 0.62), 0.45, 0.9);
      } else if (hue) {
        hh = ((sat < 0.12 ? hue : hh + (hue === 300 ? 145 : hue)) % 360 + 360) % 360;
        sat = clamp01(Math.max(sat * 1.28, 0.64), 0.45, 0.94);
      }
      if (pastel) {
        if (target === undefined) sat = clamp01(sat * 0.55, 0.16, 0.54);
        lit = clamp01(lit + (0.86 - lit) * 0.34, 0.24, 0.93);
      }
      const c2 = (1 - Math.abs(2 * lit - 1)) * sat,
        x2 = c2 * (1 - Math.abs(((hh / 60) % 2) - 1)),
        m2 = lit - c2 / 2;
      let r1 = 0, g1 = 0, b1 = 0;
      if (hh < 60) ((r1 = c2), (g1 = x2));
      else if (hh < 120) ((r1 = x2), (g1 = c2));
      else if (hh < 180) ((g1 = c2), (b1 = x2));
      else if (hh < 240) ((g1 = x2), (b1 = c2));
      else if (hh < 300) ((r1 = x2), (b1 = c2));
      else ((r1 = c2), (b1 = x2));
      d[i] = (Math.round((r1 + m2) * 255) >> 3) << 3;
      d[i + 1] = (Math.round((g1 + m2) * 255) >> 2) << 2;
      d[i + 2] = (Math.round((b1 + m2) * 255) >> 3) << 3;
    }
    m.c.putImageData(img, 0, 0);
    map.set(key, m.cv);
    return m.cv;
  }
  const dyeSprite = (spr, hue, pastel) =>
    !spr || !spr.src || (!hue && !pastel) ? spr : Object.assign({}, spr, { src: dyeSource(spr.src, hue, pastel) });

  /* ---------- Characters ---------- */
  // The device keeps a character as three layers (body, eyes, mouth), each large (Tama view) and small
  // (Field view). sim-data.js holds where the face sits on every body frame.
  const shiftAt = (str, f) => (str[f * 2] === '.' ? null : [str.charCodeAt(f * 2) - 105, str.charCodeAt(f * 2 + 1) - 105]);
  function character(fw, cid, smallView) {
    const entry = SIM_DATA.fw[fw].chars[cid];
    if (!entry || !has(fw)) return null;
    const [g0, ri] = entry,
      r = SIM_DATA.rigs[ri];
    let waiting = false;
    const part = (i, w, h, n) => {
      const e = load(fw, 'main', g0 + i, 0);
      if (!e.ok && !e.miss) waiting = true;
      return e.ok ? e.spr || (e.spr = { src: e.img, w, h, n, cols: Math.max(1, Math.round(e.img.naturalWidth / w)) }) : null;
    };
    // Each zoom has its own three sheets. A delayed close-up should not hide a ready field portrait.
    const big = smallView === true ? null : [part(0, 64, 64, 20), part(1, 64, 32, 20), r[2] !== null ? part(2, 64, 32, 18) : null],
      small = smallView === false ? null : [part(3, 32, 32, 24), part(4, 32, 16, 14), r[7] !== null ? part(5, 32, 16, 14) : null];
    if (waiting) return PENDING;
    if ((big && (!big[0] || !big[1] || (r[2] !== null && !big[2]))) ||
        (small && (!small[0] || !small[1] || (r[7] !== null && !small[2])))) return null;
    return { big, small, rig: r };
  }
  // Start reading the sprites a screen needs first (menus, lettering, the field and the Tama) so they are ready when
  // drawn. Only with device graphics in use.
  const CORE = /^(font|digits|ampm|title|lablogo|menubg|box|tag|sel$|pill$|arrows$|tri$|buttons$|gcoin$|gbag$|meter$|lock$|cross$|spacebg$|cellbg$|l_(title|logo|room|frame|bg\d)$)/;
  function warm(fw, fid, cid) {
    if (!SIM_DATA.fw[fw] || !has(fw)) return;
    for (const [name, id] of Object.entries(SIM_DATA.fw[fw].roles)) if (CORE.test(name)) for (const pal of SIM_DATA.pals[name] || [0]) load(fw, 'main', id, pal);
    if (fid) {
      const f = fieldOf(fw, fid);
      for (const k of ['bg', 'map', 'wide']) (f[k] || []).forEach((id) => id !== null && id !== undefined && load(fw, 'main', id, 0));
    }
    if (cid) character(fw, cid);
  }
  // Draw a character. pose = { b: body frame, e: eyes frame (or -1), m: mouth frame (or -1) }.
  // (x, y) is the top-left of the 64 x 64 (or 32 x 32) cell. eyesFrom lets another character lend its eyes (genes).
  function drawChar(c, fw, cid, pose, x, y, o = {}) {
    const small = !!o.small,
      size = small ? 32 : 64;
    const ch = character(fw, cid, small);
    c.save();
    if (o.flip) {
      c.translate(x + size, y);
      c.scale(-1, 1);
      x = 0;
      y = 0;
    }
    if (o.alpha !== undefined) c.globalAlpha = o.alpha;
    if (ch && ch !== PENDING) {
      const [body, eyes, mouth] = small ? ch.small : ch.big,
        r = ch.rig;
      let b = pose.b;
      // The small sprite has four extra frames before its sleeping and sick frames.
      if (small) b = b >= 18 ? b + 4 : b >= 14 ? b + 6 : b;
      b = Math.min(b, body.n - 1);
      draw(c, o.hue || o.pastel ? dyeSprite(body, o.hue, o.pastel) : body, b, x, y);
      const sh = shiftAt(small ? r[9] : r[4], b);
      if (sh) {
        let donor = o.eyesFrom && o.eyesFrom !== cid ? character(fw, o.eyesFrom, small) : null;
        if (donor === PENDING) donor = null;
        const eo = small ? [r[5], r[6]] : [r[0], r[1]],
          mo = small ? [r[7], r[8]] : [r[2], r[3]];
        // The eyes sheet has a second set for a turned head; this simulator uses the front-facing set.
        const ef = small ? ([0, 1, 2, 3, 5, 3, 4, 5, 0, 4, 10, 2][pose.e] ?? 0) : pose.e;
        const mf = small ? ([0, 1, 2, 3, 4, 5, 6, 3, 1, 1][pose.m] ?? 0) : pose.m;
        if (pose.e >= 0 && eyes) {
          const de = donor ? (small ? donor.small[1] : donor.big[1]) : null;
          if (de) {
            // Inherited eyes keep their own shape and sit where this body's own eyes would: centre on centre.
            const a = inkBox(eyes),
              b = inkBox(de);
            draw(c, de, Math.min(ef, de.n - 1), x + eo[0] + sh[0] + Math.round(a.x + a.w / 2 - b.x - b.w / 2), y + eo[1] + sh[1] + Math.round(a.y + a.h / 2 - b.y - b.h / 2));
          } else draw(c, eyes, Math.min(ef, eyes.n - 1), x + eo[0] + sh[0], y + eo[1] + sh[1]);
        }
        if (pose.m >= 0 && mouth && mo[0] !== null) draw(c, mouth, Math.min(mf, mouth.n - 1), x + mo[0] + sh[0], y + mo[1] + sh[1]);
      }
    } else {
      // Guide graphics: the guide's own portrait, moved a little to stand in for the animation frames.
      const info = ATLAS.names[cid];
      const e = info ? sitePic(info.img) : null;
      if (e && e.ok) {
        const iw = e.img.naturalWidth,
          ih = e.img.naturalHeight,
          k = small ? 0.5 : 1;
        const b = pose.b;
        let sx = 1,
          sy = 1,
          dy = 0,
          lie = b === 14 || b === 15;
        if (b === 1) dy = -1;
        if (b === 2 || b === 4) sy = 0.9;
        if (b === 3 || b === 10) ((sy = 1.06), (dy = -2));
        if (b >= 18) dy = b % 2;
        // A sleeping or blinking Tama shuts its eyes, as the device's own frames do (pose.e 7, or none while asleep).
        const base = lie || pose.e === 7 || pose.e === -1 ? shutEyes(e.img) : e.img,
          dw = Math.round(iw * k * sx),
          dh = Math.round(ih * k * sy),
          pic = o.hue || o.pastel ? dyeSource(base, o.hue, o.pastel) : base;
        if (lie) {
          c.translate(x + size / 2, y + size - Math.round(iw * k * 0.5));
          c.rotate(Math.PI / 2);
          c.drawImage(pic, -dh / 2, -dw / 2, dh, dw);
        } else c.drawImage(pic, x + Math.round((size - dw) / 2), y + size - dh + Math.round(dy * k), dw, dh);
      } else {
        // The portrait is still on its way: a soft outline of a Tama stands in, not a blank disc.
        const cx = x + size / 2,
          cy = y + size * 0.66,
          r = size * 0.27;
        disc(c, cx, cy + r * 0.92, r * 0.9, r * 0.16, 'rgba(28,42,74,.14)');
        disc(c, cx, cy, r + 1, r * 0.92 + 1, 'rgba(28,42,74,.3)');
        disc(c, cx, cy, r, r * 0.92, 'rgba(255,255,255,.82)');
        disc(c, cx - r * 0.3, cy - r * 0.34, r * 0.3, r * 0.2, '#ffffff');
        c.fillStyle = 'rgba(28,42,74,.45)';
        for (const side of [-1, 1]) c.fillRect(Math.round(cx + side * r * 0.36) - (small ? 1 : 2), Math.round(cy - r * 0.05), small ? 2 : 4, small ? 1 : 2);
      }
    }
    c.restore();
  }
  // Where a character is painted inside its 64 x 64 cell in Tama view, as drawChar draws it: { x, y, w, h }, or null
  // while its picture is still on its way. Clean Tama works its foam and sponge round this edge.
  function charBox(fw, cid) {
    const ch = character(fw, cid, false);
    if (ch === PENDING) return null;
    if (ch) return inkBox(ch.big[0]);
    const info = ATLAS.names[cid],
      e = info ? sitePic(info.img) : null;
    if (!e || !e.ok) return null;
    const iw = e.img.naturalWidth,
      ih = e.img.naturalHeight;
    e.sprite = e.sprite || { src: e.img, w: iw, h: ih };
    const ink = inkBox(e.sprite);
    return { x: Math.round((64 - iw) / 2) + ink.x, y: 64 - ih + ink.y, w: ink.w, h: ink.h };
  }
  // Ask for these characters' portraits now, so they are there when a Tama hatches or evolves into one.
  function preload(cids) {
    for (const cid of cids) {
      const info = ATLAS.names[cid];
      if (info && info.img) sitePic(info.img);
    }
  }
  function draw(c, s, f, x, y, flip) {
    if (!s || !s.src) return;
    f = Math.max(0, Math.min(s.n - 1, f | 0));
    const sx = (f % s.cols) * s.w,
      sy = Math.floor(f / s.cols) * s.h;
    if (flip) {
      c.save();
      c.translate(Math.round(x) + s.w, Math.round(y));
      c.scale(-1, 1);
      c.drawImage(s.src, sx, sy, s.w, s.h, 0, 0, s.w, s.h);
      c.restore();
    } else c.drawImage(s.src, sx, sy, s.w, s.h, Math.round(x), Math.round(y), s.w, s.h);
  }
  // Stretch a panel sprite to any size by keeping its corners and repeating its edges and middle.
  function panel(c, s, x, y, w, h, edge = 6, f = 0) {
    if (!s || !s.src) return;
    const ink = inkBox(s);
    const sx0 = (f % s.cols) * s.w + ink.x,
      sy0 = Math.floor(f / s.cols) * s.h + ink.y;
    edge = Math.min(edge, Math.floor(ink.w / 2) - 1, Math.floor(ink.h / 2) - 1, Math.floor(w / 2), Math.floor(h / 2));
    const xs = [0, edge, ink.w - edge, ink.w],
      ys = [0, edge, ink.h - edge, ink.h],
      dx = [x, x + edge, x + w - edge, x + w],
      dy = [y, y + edge, y + h - edge, y + h];
    for (let j = 0; j < 3; j++)
      for (let i = 0; i < 3; i++) {
        const sw = xs[i + 1] - xs[i],
          sh = ys[j + 1] - ys[j],
          dw = dx[i + 1] - dx[i],
          dh = dy[j + 1] - dy[j];
        if (sw > 0 && sh > 0 && dw > 0 && dh > 0) c.drawImage(s.src, sx0 + xs[i], sy0 + ys[j], sw, sh, dx[i], dy[j], dw, dh);
      }
  }

  /* ---------- Text ---------- */
  // The device font is a sheet of 16 x 16 cells. sim-data.js lists, for each character, its cell and the
  // part of the cell it fills. The guide-graphics font is painted into the same cells from the site's typeface.
  const fonts = { device: null, lite: null, deviceFw: '' };
  const BAND_Y = 48,
    BAND_H = 96; // cells 192-575 hold everything the simulators print
  const tinted = new Map();
  function liteFont() {
    if (fonts.lite) return fonts.lite;
    const m = mk(1024, BAND_H),
      c = m.c,
      metrics = {};
    c.fillStyle = '#fff';
    c.textBaseline = 'alphabetic';
    c.font = '700 12px "DM Sans", system-ui, sans-serif';
    for (const [ch, [gi]] of Object.entries(SIM_DATA.font)) c.fillText(ch === '×' ? 'x' : ch, (gi % 64) * 16 + 2, Math.floor(gi / 64) * 16 - BAND_Y + 12.5);
    // Hard edges, so the letters stay crisp when the screen is enlarged.
    const img = c.getImageData(0, 0, 1024, BAND_H),
      d = img.data;
    for (let i = 0; i < d.length; i += 4) {
      d[i + 3] = d[i + 3] > 105 ? 255 : 0;
      d[i] = d[i + 1] = d[i + 2] = 255;
    }
    c.putImageData(img, 0, 0);
    for (const [ch, [gi]] of Object.entries(SIM_DATA.font)) {
      const x0 = (gi % 64) * 16,
        y0 = Math.floor(gi / 64) * 16 - BAND_Y;
      let lo = 16,
        hi = -1;
      for (let x = 0; x < 16; x++) for (let y = 0; y < 16; y++) if (d[((y0 + y) * 1024 + x0 + x) * 4 + 3]) ((lo = Math.min(lo, x)), (hi = Math.max(hi, x)));
      metrics[ch] = hi < 0 ? [gi, 0, 3] : [gi, lo, hi - lo + 1];
    }
    fonts.lite = { cv: m.cv, metrics, lite: true };
    return fonts.lite;
  }
  if (document.fonts && document.fonts.ready)
    document.fonts.ready.then(() => {
      fonts.lite = null;
      tinted.clear();
    });
  function fontFor(fw) {
    if (!has(fw)) return liteFont();
    if (fonts.device && fonts.deviceFw === fw) return fonts.device;
    const id = SIM_DATA.fw[fw].roles.font;
    const e = id === undefined ? null : load(fw, 'main', id, 0);
    if (!e || !e.ok) return liteFont();
    const m = mk(1024, BAND_H);
    m.c.drawImage(e.img, 0, BAND_Y, 1024, BAND_H, 0, 0, 1024, BAND_H);
    fonts.device = { cv: m.cv, metrics: SIM_DATA.font, lite: false };
    fonts.deviceFw = fw;
    tinted.clear();
    return fonts.device;
  }
  function tint(font, color) {
    const key = (font.lite ? 'L' : 'D') + color;
    let cv = tinted.get(key);
    if (cv) return cv;
    const m = mk(1024, BAND_H);
    m.c.drawImage(font.cv, 0, 0);
    m.c.globalCompositeOperation = 'source-in';
    m.c.fillStyle = color;
    m.c.fillRect(0, 0, 1024, BAND_H);
    tinted.set(key, m.cv);
    return m.cv;
  }
  const SPACE = 4;
  // The device font has no curly quotes, dots or ticks: use the nearest character it does have.
  const plain = (str) => String(str).replace(/[’‘]/g, "'").replace(/[“”]/g, '"').replace(/…/g, '...').replace(/[●✓]/g, '★').replace(/½/g, '1/2').replace(/∞/g, '');
  function textW(fw, str) {
    const f = fontFor(fw);
    let w = 0;
    for (const ch of plain(str)) {
      const g = f.metrics[ch];
      w += g ? g[2] + 1 : SPACE;
    }
    return Math.max(0, w - 1);
  }
  // Draw one line. align: 'left' (default), 'center' or 'right' about x. Returns the width drawn.
  function text(c, fw, str, x, y, color = '#12127a', o = {}) {
    str = plain(str);
    const f = fontFor(fw),
      sheet = tint(f, color),
      w = textW(fw, str);
    let px = Math.round(o.align === 'center' ? x - w / 2 : o.align === 'right' ? x - w : x);
    if (o.shadow) text(c, fw, str, px + 1, y + 1, o.shadow);
    for (const ch of str) {
      const g = f.metrics[ch];
      if (!g) {
        px += SPACE;
        continue;
      }
      c.drawImage(sheet, (g[0] % 64) * 16 + g[1], Math.floor(g[0] / 64) * 16 - BAND_Y, g[2], 16, px, Math.round(y), g[2], 16);
      px += g[2] + 1;
    }
    return w;
  }
  // Break a sentence into lines that fit a width.
  function wrapText(fw, str, width) {
    const lines = [];
    for (const para of String(str).split('\n')) {
      let line = '';
      for (const word of para.split(' ')) {
        const tryLine = line ? line + ' ' + word : word;
        if (line && textW(fw, tryLine) > width) {
          lines.push(line);
          line = word;
        } else line = tryLine;
      }
      lines.push(line);
    }
    return lines;
  }
  // The device's large numerals (score boxes, the clock). Falls back to the text font.
  const DIGITS = ' 0123456789+-^/:G';
  function digits(c, fw, str, x, y, o = {}) {
    const s = role(fw, 'digits');
    str = String(str);
    const adv = o.adv || 10,
      w = str.length * adv;
    let px = Math.round(o.align === 'center' ? x - w / 2 : o.align === 'right' ? x - w : x);
    if (s.lite) return text(c, fw, str, o.align === 'center' ? x : o.align === 'right' ? x : px, y, o.color || '#12127a', { align: o.align });
    for (const ch of str) {
      const i = DIGITS.indexOf(ch);
      if (i > 0) draw(c, s, i, px - 3, y);
      px += adv;
    }
    return w;
  }

  return {
    init,
    has,
    packReady,
    usingPack,
    setUsePack,
    storedCount,
    warm,
    missing,
    packCount,
    importZip,
    clearPacks,
    neededFiles,
    onChange: (fn) => (listeners.add(fn), () => listeners.delete(fn)),
    scene: liteScene,
    role,
    byId,
    field,
    food,
    lab,
    dyeSprite,
    character,
    drawChar,
    charBox,
    draw,
    panel,
    text,
    textW,
    wrapText,
    digits,
    inkBox,
    liteIcon,
    lite,
    mk,
    // Guide graphics drawn every frame (sim.js uses them when no device graphics are loaded).
    preload,
    // Whether a character's portrait has already arrived (it never asks for one): for the checks.
    hasPortrait: (cid) => !!(ATLAS.names[cid] && (sitePics.get(ATLAS.names[cid].img) || {}).ok),
    live: { planet: planetLive, space: spaceLive, galaxy: galaxyLive, cell: cellLive, cellSpot, cellBubble, ambient, wash: washLive, foam: foamPuff, dust: dustPuff },
    FWS,
    FIELD_TONES,
    get stored() {
      return FWS.reduce((n, fw) => n + have[fw].size, 0);
    },
    get catalogRecords() {
      return catalogCount;
    },
  };
})();
