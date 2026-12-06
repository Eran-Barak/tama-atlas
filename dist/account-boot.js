// Runs before every other script of the guide.
// When the account sync has newer progress from another device waiting (see account.js), it is put in place
// here, before anything reads the saved data, so the page that follows starts from it.
(() => {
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
