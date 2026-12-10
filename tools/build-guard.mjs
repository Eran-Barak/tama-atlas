// What must never be published, and the one collision the build settles by itself.
//
// build-offline.mjs uses these before it writes anything, and the publishing workflow runs that build first, so a
// site with a merge collision left in a file, or with a script that cannot run, is stopped there and the version
// already on tamaatlas.com stays. check-build.mjs uses them too, and tries each rule on made-up files.
//
// Why: on December 10, 2026 two branches that had both changed the site were merged. They collided on the
// generated lines of dist/sw.js, the collision was "settled" by running the build, and the build of that day
// rewrote the first copy of each line and left Git's markers in the file. The service worker could not be read by
// any browser for four and a half hours (offline use and Add to Home Screen for new visitors), and no check noticed.
import vm from 'node:vm';

// The numbers of the lines Git leaves in a file when two changes collide: <<<<<<< and >>>>>>> with a name after
// them, and the ======= (or |||||||) between the two versions. A row of equals signs alone is not counted.
export function conflictLines(text) {
  const lines = text.split('\n');
  const ends = lines.some((line) => /^(<{7}|>{7})( |$)/.test(line));
  if (!ends) return [];
  const found = [];
  lines.forEach((line, i) => {
    if (/^(<{7}|>{7}|\|{7})( |$)/.test(line) || line === '=======') found.push(i + 1);
  });
  return found;
}

// dist/sw.js holds three lines this build writes afresh every time: const VERSION=, const SHELL= and const ART=.
// Two branches that both changed the site always collide on them. Since they are rewritten anyway, such a
// collision is settled here: the markers go, and one copy of each line stays for the build to fill in.
// A collision that touches any other line of the file needs a person, and throws.
export function settleGenerated(text, names = ['VERSION', 'SHELL', 'ART']) {
  if (!conflictLines(text).length) return text;
  const generated = new RegExp('^const (' + names.join('|') + ')=.*;$');
  const out = [];
  const kept = new Set();
  let depth = 0;
  for (const line of text.split('\n')) {
    if (/^<{7}( |$)/.test(line)) {
      depth++;
      continue;
    }
    if (/^>{7}( |$)/.test(line)) {
      depth--;
      if (depth < 0) throw new Error('dist/sw.js has a merge conflict marker with no beginning. Repair the file by hand.');
      continue;
    }
    if (depth > 0 && (line === '=======' || /^\|{7}( |$)/.test(line))) continue;
    const name = (generated.exec(line) || [])[1];
    if (depth > 0 && !line.trim()) continue;
    if (depth > 0 && !name) {
      throw new Error(
        'dist/sw.js has a merge conflict outside its generated lines (' + line.slice(0, 60) + '). ' +
          'Keep one version of that part by hand, remove the <<<<<<<, ======= and >>>>>>> lines, and build again.',
      );
    }
    if (name) {
      if (kept.has(name)) continue;
      kept.add(name);
    }
    out.push(line);
  }
  if (depth !== 0) throw new Error('dist/sw.js has a merge conflict marker with no end. Repair the file by hand.');
  return out.join('\n');
}

// How many times each generated line appears. The build needs exactly one of each.
export function generatedCounts(text, names = ['VERSION', 'SHELL', 'ART']) {
  return Object.fromEntries(names.map((name) => [name, (text.match(new RegExp('^const ' + name + '=', 'gm')) || []).length]));
}

// '' when the text is a script a browser can read, otherwise what is wrong with it and where.
// (Every script in dist/ is a classic script. Nothing is run here: the text is only read.)
export function scriptFault(code, name) {
  try {
    new vm.Script(code, { filename: name });
    return '';
  } catch (err) {
    const at = /:(\d+)\n/.exec(String(err.stack || '')) || [];
    return err.message + (at[1] ? ' (line ' + at[1] + ')' : '');
  }
}

// Files in dist/ that are text, where a marker or a syntax error can hide.
export const isText = (path) => /\.(js|css|html|xml|txt|json|webmanifest|svg)$/.test(path) || /(^|\/)_headers$/.test(path);
