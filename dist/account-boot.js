// Runs before every other script of the guide.
// When the account sync has newer progress from another device waiting (see account.js), it is put in place
// here, before anything reads the saved data, so the page that follows starts from it.
(() => {
  // Was nothing of the guide's stored when this page opened? account.js uses the answer (see recover() there).
  // Asked here because the scripts that follow may store their defaults before account.js runs.
  let empty = false;
  try {
    empty = true;
    for (let i = 0; i < localStorage.length; i++) if (String(localStorage.key(i)).startsWith('paradise-')) empty = false;
  } catch {
    empty = false; // storage is blocked: nothing could be put back anyway
  }
  window.taEmptyStart = empty;
  // The guide's address is tamaatlas.com: www.tamaatlas.com sends visitors there (the owner's decision, December 11,
  // 2026). Each address keeps its own saved data, so a browser with nothing of the guide saved at www goes straight
  // over, and one with saved progress is first offered to bring it along (wwwMove in tracker.js).
  if (empty && location.hostname === 'www.tamaatlas.com') {
    location.replace('https://tamaatlas.com' + location.pathname + location.search + location.hash);
    return;
  }
  try {
    const raw = localStorage.getItem('paradise-account-incoming');
    if (!raw) return;
    localStorage.removeItem('paradise-account-incoming');
    const applied = {};
    for (const [key, e] of Object.entries(JSON.parse(raw))) {
      if (!/^paradise-[a-z0-9-]{1,60}$/.test(key) || key.startsWith('paradise-account') || !e || typeof e.t !== 'number') continue;
      if (e.v === null) localStorage.removeItem(key);
      else if (typeof e.v === 'string') localStorage.setItem(key, e.v);
      else continue;
      applied[key] = e.t;
    }
    localStorage.setItem('paradise-account-applied', JSON.stringify(applied));
  } catch {
    /* storage is blocked or full: the guide carries on with what it has */
  }
})();
