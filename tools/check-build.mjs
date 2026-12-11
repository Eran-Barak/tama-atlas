#!/usr/bin/env node
// Build check:   node tools/check-build.mjs
//
// Reads the files themselves, with no browser and no server, and takes a second or two. It looks for the
// faults that slip through when two branches are merged or a change is published unchecked:
//   1. a merge collision left in any file of the repository (Git's <<<<<<<, ======= and >>>>>>> lines);
//   2. a script that cannot be read: the site's own in dist/ (browser scripts), the server's in worker/ and
//      the tools' in tools/;
//   3. a service worker (dist/sw.js) with a generated line missing or doubled, with a file in its lists that is
//      not in dist/, or without a file the pages load (index.html's own, and the simulators fetched on demand);
//   4. a page that names a file dist/ does not have;
//   5. a source the pages ask for by a name that dist/meta.js does not have (that stopped the Sources & credits
//      sheet from opening on December 10, 2026), or a source with no title, note or https link;
//   6. a settings file that is not valid JSON;
//   7. the build's own guard (tools/build-guard.mjs), tried on made-up files, including the collision in sw.js
//      that was published on December 10, 2026.
// Ends with "problems: 0" when all is well.
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { dirname, join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';
import { conflictLines, generatedCounts, isText, scriptFault, settleGenerated } from './build-guard.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const dist = join(root, 'dist');
let problems = 0;
const check = (name, ok, detail = '') => {
  if (ok) return console.log('ok       ' + name);
  problems++;
  console.log('PROBLEM  ' + name + (detail ? '  ->  ' + detail : ''));
};
const read = (path) => readFileSync(join(root, path), 'utf8');

/* ---- 1. no merge collision left anywhere ---- */
const walk = (dir) =>
  readdirSync(dir).flatMap((name) => {
    if (name === '.git' || name === 'node_modules') return [];
    const path = join(dir, name);
    return statSync(path).isDirectory() ? walk(path) : [path];
  });
// The files Git keeps, or every file in the folder where Git is not at hand (a zipped copy of the guide).
const tracked = spawnSync('git', ['ls-files', '-z'], { cwd: root, encoding: 'utf8' });
const everyFile = (tracked.status === 0 && tracked.stdout ? tracked.stdout.split('\0').filter(Boolean) : walk(root).map((path) => relative(root, path).split(sep).join('/'))).filter((path) =>
  existsSync(join(root, path)),
);
const textFile = (path) => isText(path) || /\.(md|mjs|py|sh|yml|yaml|toml|sql)$/.test(path) || /(^|\/)\.gitignore$/.test(path);
const collided = everyFile
  .filter(textFile)
  .map((path) => [path, conflictLines(read(path))])
  .filter(([, lines]) => lines.length);
check(
  'no file holds a merge collision (' + everyFile.filter(textFile).length + ' text files read)',
  !collided.length,
  collided.map(([path, lines]) => path + ' line ' + lines.slice(0, 3).join(', ')).join('; '),
);

/* ---- 2. every script can be read ---- */
const siteScripts = readdirSync(dist).filter((name) => name.endsWith('.js')).sort();
const unreadable = siteScripts.map((name) => [name, scriptFault(read('dist/' + name), 'dist/' + name)]).filter(([, fault]) => fault);
check('the site’s ' + siteScripts.length + ' scripts can be read by a browser', !unreadable.length, unreadable.map(([name, fault]) => 'dist/' + name + ': ' + fault).join('; '));
const modules = [...readdirSync(join(root, 'worker')).filter((name) => name.endsWith('.js')).map((name) => 'worker/' + name), ...readdirSync(join(root, 'tools')).filter((name) => name.endsWith('.mjs')).map((name) => 'tools/' + name)];
// Read from standard input as a module: "node --check worker/index.js" passes a broken module whose name ends
// in .js, because Node first takes such a file for the older kind of script and stops looking.
const broken = modules
  .map((path) => [path, spawnSync(process.execPath, ['--check', '--input-type=module'], { input: read(path), encoding: 'utf8' })])
  .filter(([, result]) => result.status !== 0)
  .map(([path, result]) => path + ': ' + (result.stderr || '').trim().split('\n').slice(0, 5).join(' ').replace(/\s+/g, ' ').slice(0, 200));
check('the server’s and the tools’ ' + modules.length + ' scripts can be read by Node', !broken.length, broken.join('; '));

/* ---- 3. the service worker ---- */
const sw = read('dist/sw.js');
const counts = generatedCounts(sw);
check(
  'sw.js has one line each for its version, its core files and its art',
  Object.values(counts).every((count) => count === 1),
  Object.entries(counts).map(([name, count]) => name + ' × ' + count).join(', '),
);
const listOf = (name) => {
  try {
    return JSON.parse((new RegExp('^const ' + name + '=(.*);$', 'm').exec(sw) || [])[1]);
  } catch {
    return null;
  }
};
const version = listOf('VERSION'),
  shell = listOf('SHELL'),
  art = listOf('ART');
check('sw.js names its version and lists its files', /^tama-atlas-[0-9a-f]{12}$/.test(version || '') && Array.isArray(shell) && Array.isArray(art) && shell.length > 20 && art.length > 100, String(version));
const listedFiles = [...(shell || []), ...(art || [])].filter((path) => path !== './');
const absent = listedFiles.filter((path) => !existsSync(join(dist, path)));
check('every file sw.js saves for offline use is in dist/ (' + listedFiles.length + ')', !absent.length, absent.slice(0, 6).join(', '));
const repeated = listedFiles.filter((path, i) => listedFiles.indexOf(path) !== i);
check('sw.js lists no file twice', !repeated.length, repeated.slice(0, 6).join(', '));

// Exercise the installed care-notification handler with the same window ordering the browser
// supplies. No visitor profile, operating-system notification permission or network is needed.
async function clickCareNotification(tabs) {
  const scope = 'https://guide.test/atlas/', actions = [];
  const windows = tabs.map(([path, result], i) => ({
    url: new URL(path, scope).href,
    async navigate(href) {
      actions.push('route ' + i + ' ' + href);
      if (result === 'closed') throw new Error('Window closed');
      return result === 'missing' ? null : this;
    },
    async focus() { actions.push('focus ' + i); },
  }));
  let click, completed;
  const self = {
    registration: { scope },
    addEventListener(type, callback) { if (type === 'notificationclick') click = callback; },
    clients: {
      async matchAll(options) {
        if (options.type !== 'window' || !options.includeUncontrolled) throw new Error('Expected all open windows');
        return windows;
      },
      async openWindow(href) { actions.push('open ' + href); },
    },
  };
  vm.runInNewContext(sw, { self, URL });
  click({ notification: { close() { actions.push('close'); } }, waitUntil(promise) { completed = promise; } });
  await completed;
  return actions.join(' | ');
}
const notificationCases = [
  ['prefers the tracker and corrects a stale creation hash', [['#foods'], ['index.html#tama']], 'route 1 https://guide.test/atlas/index.html#tama | focus 1'],
  ['returns an existing guide to My Tama', [['?shell=blue#growth']], 'route 0 https://guide.test/atlas/?shell=blue#tama | focus 0'],
  ['skips unrelated pages', [['info.html'], ['/other/index.html'], ['https://outside.test/atlas/']], 'open https://guide.test/atlas/index.html#tama'],
  ['uses a surviving guide after a tab closes', [['#tama', 'closed'], ['#codes']], 'route 0 https://guide.test/atlas/#tama | route 1 https://guide.test/atlas/#tama | focus 1'],
  ['opens My Tama when navigation returns no window', [['#foods', 'missing']], 'route 0 https://guide.test/atlas/#tama | open https://guide.test/atlas/index.html#tama'],
  ['opens My Tama with no windows', [], 'open https://guide.test/atlas/index.html#tama'],
];
for (const [name, tabs, expected] of notificationCases) {
  const actions = await clickCareNotification(tabs);
  check('care notification ' + name, actions === 'close | ' + expected, actions);
}

/* ---- 4. the page's own files ---- */
const page = read('dist/index.html');
const local = (path) => !/^(https?:|mailto:|data:|#|\/\/)/.test(path);
const named = [...page.matchAll(/<(?:script|link|img|source)\b[^>]*?\b(?:src|href)="([^"]+)"/g)].map((m) => m[1]).filter(local).map((path) => path.split(/[?#]/)[0]);
const missing = named.filter((path) => !existsSync(join(dist, path)));
check('index.html names only files that dist/ has (' + named.length + ')', named.length > 30 && !missing.length, missing.join(', '));
// What must work offline at once: the page's scripts and stylesheets, and the simulators fetched when one is opened.
const loaded = named.filter((path) => /\.(js|css)$/.test(path));
const hub = read('dist/sim-hub.js');
const onDemand = (() => {
  try {
    return vm.runInNewContext((/const FILES = (\[[^\]]*\]);/.exec(hub) || [])[1] || 'null');
  } catch {
    return null;
  }
})();
check('the simulators’ own list of files can be read', Array.isArray(onDemand) && onDemand.length >= 6, String(onDemand));
const unsaved = [...loaded, ...(onDemand || [])].filter((path) => !(shell || []).includes(path));
check('every script and stylesheet the pages load is saved for offline use', !unsaved.length, unsaved.join(', '));
const gone = (onDemand || []).filter((path) => !existsSync(join(dist, path)));
check('every simulator file is in dist/', !gone.length, gone.join(', '));

/* ---- 5. sources named by the pages ---- */
const sources = (() => {
  try {
    return vm.runInNewContext(read('dist/meta.js') + '\n;SOURCES;');
  } catch (err) {
    return null;
  }
})();
check('the list of sources in meta.js can be read', sources && Object.keys(sources).length > 30, sources ? String(Object.keys(sources).length) : 'not readable');
if (sources) {
  const unknown = [];
  let asked = 0;
  for (const name of siteScripts) {
    const text = read('dist/' + name);
    // refs('a', 'b') and listSources(['a', 'b']) with the names written out. A list made by code, such as the
    // Codes list that leaves the Shop source out, still has its names written out inside the brackets.
    for (const call of text.matchAll(/\b(?:refs|listSources)\(([^()]*)\)/g)) {
      for (const key of call[1].matchAll(/'([A-Za-z][\w-]*)'/g)) {
        asked++;
        if (!Object.hasOwn(sources, key[1])) unknown.push(name + ' asks for ' + key[1]);
      }
    }
    for (const use of text.matchAll(/\bSOURCES\.([A-Za-z_]\w*)|\bSOURCES\['([^']+)'\]/g)) {
      asked++;
      const key = use[1] || use[2];
      if (!Object.hasOwn(sources, key)) unknown.push(name + ' asks for ' + key);
    }
  }
  check('every source the pages ask for by name is in meta.js (' + asked + ' uses)', asked > 40 && !unknown.length, unknown.join('; '));
  const unfinished = Object.entries(sources)
    .filter(([, entry]) => !Array.isArray(entry) || entry.length < 3 || !entry[0] || !entry[1] || !/^https:\/\/[^\s]+$/.test(entry[2]))
    .map(([key]) => key);
  check('every source has a title, a note and an https link', !unfinished.length, unfinished.join(', '));
}

/* ---- 6. settings files ---- */
const jsonFiles = ['dist/manifest.webmanifest', 'dist/art/sim/index.json', 'vercel.json', '.agents/environment.json'].filter((path) => existsSync(join(root, path)));
const invalid = jsonFiles.filter((path) => {
  try {
    JSON.parse(read(path));
    return false;
  } catch {
    return true;
  }
});
check('the settings files are valid JSON (' + jsonFiles.join(', ') + ')', jsonFiles.length >= 3 && !invalid.length, invalid.join(', '));

/* ---- 7. the build's guard, on made-up files ---- */
const throws = (fn) => {
  try {
    fn();
    return '';
  } catch (err) {
    return err.message;
  }
};
const worker = ["'use strict';", '// comment', 'const VERSION="tama-atlas-000000000000";', 'const SHELL=["./","app.js"];', 'const ART=["art/a.png"];', "self.addEventListener('install',()=>{});", ''].join('\n');
// The file as it stood on main on December 10, 2026: one collision inside another, on the generated lines only.
const december10 = [
  "'use strict';",
  '// comment',
  '<<<<<<< HEAD',
  '<<<<<<< HEAD',
  'const VERSION="tama-atlas-aaaaaaaaaaaa";',
  'const SHELL=["./","app.js","sim-toys.js"];',
  '=======',
  'const VERSION="tama-atlas-bbbbbbbbbbbb";',
  '=======',
  'const VERSION="tama-atlas-cccccccccccc";',
  '>>>>>>> origin/main',
  'const SHELL=["./","app.js"];',
  '>>>>>>> origin/main',
  'const ART=["art/a.png"];',
  "self.addEventListener('install',()=>{});",
  '',
].join('\n');
check('a clean file has no collision, and a row of equals signs alone is not one', !conflictLines(worker).length && !conflictLines('Title\n=======\ntext\n').length);
check('Git’s markers are found, each on its line', JSON.stringify(conflictLines(december10)) === '[3,4,7,9,11,13]', JSON.stringify(conflictLines(december10)));
check('a clean sw.js passes through the guard unchanged', settleGenerated(worker) === worker);
const settled = throws(() => settleGenerated(december10)) || settleGenerated(december10);
check(
  'the December 10 collision is settled: no markers, one of each generated line, a script that reads',
  !conflictLines(settled).length && Object.values(generatedCounts(settled)).every((count) => count === 1) && !scriptFault(settled, 'sw.js') && settled.includes("self.addEventListener('install'"),
  settled.slice(0, 200),
);
check('the published file of that day could not be read as a script', Boolean(scriptFault(december10, 'sw.js')));
const inCode = worker.replace("self.addEventListener('install',()=>{});", "<<<<<<< HEAD\nself.addEventListener('install',()=>{});\n=======\nself.addEventListener('install',()=>{1});\n>>>>>>> other");
check('a collision in the service worker’s own code is refused, not guessed at', /outside its generated lines/.test(throws(() => settleGenerated(inCode))));
check('a collision with no end is refused', /no end/.test(throws(() => settleGenerated(worker + '<<<<<<< HEAD\nconst ART=["art/b.png"];\n'))));
check('a script with a syntax error is named with its line', /line 2/.test(scriptFault('const a = 1;\nconst b = ;\n', 'x.js')), scriptFault('const a = 1;\nconst b = ;\n', 'x.js'));

console.log('problems:', problems);
process.exit(problems ? 1 : 0);
