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
//      that was published on December 10, 2026;
//   8. the rule on the main branch (.github/main-branch-rule.json) and the job whose answer it waits for,
//      "Safe to merge?": renamed, skippable, or passing while a check failed, it would lock nothing.
// Ends with "problems: 0" when all is well.
import { spawn, spawnSync } from 'node:child_process';
import { createServer } from 'node:http';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { dirname, join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';
import { currentRelease, tokenState, waitForServiceWorker } from './deploy-checks.mjs';
import { checkLink } from './link-response.mjs';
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
// Cloudflare serves this template at the missing URL, including inside nested directories.
const notFound = read('dist/404.html');
const missingAddress = new URL('https://guide.test/missing/nested/');
const refreshHome = notFound.match(/<meta\b[^>]*http-equiv="refresh"[^>]*content="0;\s*url=([^"]+)"/i)?.[1];
const linkedHome = notFound.match(/<a\b[^>]*href="([^"]+)"/i)?.[1];
check('the 404 redirect and its fallback link reach home from a nested missing address',
  [refreshHome, linkedHome].every(target => target && URL.canParse(target, missingAddress) &&
    new URL(target, missingAddress).href === missingAddress.origin + '/'));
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
const jsonFiles = ['dist/manifest.webmanifest', 'dist/art/sim/index.json', 'vercel.json', '.agents/environment.json', '.github/main-branch-rule.json'].filter((path) => existsSync(join(root, path)));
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

/* ---- 8. the rule on main, and the job whose answer it waits for ---- */
// The owner's rule for main makes GitHub wait for one check before anything is merged. The rule is kept in
// .github/main-branch-rule.json, in the form GitHub imports as a ruleset; HANDOFF.md, "The rule on main", says
// whether it is switched on. It is only as good as that job's answer, and GitHub counts a job that was skipped
// as passed, required or not (https://docs.github.com/en/pull-requests/reference/status-checks). So the job has
// to keep its name, answer for every pull request into main, run whatever happened before it, and fail unless
// the checks succeeded.
const unquote = (value) => value.replace(/^(['"])(.*)\1$/, '$2');
// The workflows are plain YAML with two-space steps, which is all this reads: each job and its own settings.
const jobsOf = (text) => {
  const lines = text.split('\n');
  const start = lines.findIndex((line) => /^jobs:\s*$/.test(line));
  const jobs = [];
  for (let i = start + 1; start >= 0 && i < lines.length; i++) {
    if (/^[^\s#]/.test(lines[i])) break;
    const id = /^  ([A-Za-z_][\w-]*):\s*(#.*)?$/.exec(lines[i]);
    if (id) jobs.push({ id: id[1], lines: [] });
    else if (jobs.length) jobs[jobs.length - 1].lines.push(lines[i]);
  }
  return jobs.map(({ id, lines: own }) => {
    const at = (key) => own.findIndex((line) => line.startsWith('    ' + key + ':'));
    const value = (key) => (at(key) < 0 ? null : own[at(key)].slice(own[at(key)].indexOf(':') + 1).replace(/\s+#.*$/, '').trim());
    let needs = [];
    if (value('needs')) needs = unquote(value('needs')).replace(/^\[|\]$/g, '').split(',').map((name) => unquote(name.trim())).filter(Boolean);
    else if (value('needs') === '') for (let i = at('needs') + 1; i < own.length && /^      - /.test(own[i]); i++) needs.push(unquote(own[i].slice(8).trim()));
    return { id, name: value('name') ? unquote(value('name')) : id, needs, when: value('if'), text: own.join('\n') };
  });
};
// The settings under "pull_request:", or null when the workflow does not run for pull requests.
const pullRequestFilter = (text) => {
  const lines = text.split('\n');
  const on = lines.findIndex((line) => /^on:/.test(line));
  if (on < 0) return null;
  if (/^on:\s*(pull_request|\[[^\]]*\bpull_request\b[^\]]*\])\s*$/.test(lines[on])) return [];
  for (let i = on + 1; i < lines.length && !/^[^\s#]/.test(lines[i]); i++) {
    if (!/^  pull_request:\s*$/.test(lines[i])) continue;
    const filter = [];
    for (let j = i + 1; j < lines.length && /^(\s{4,}\S|\s*$)/.test(lines[j]); j++) filter.push(lines[j]);
    return filter;
  }
  return null;
};
const gateFaults = (ruleText, workflows) => {
  let rule;
  try {
    rule = JSON.parse(ruleText);
  } catch {
    return ['the rule file is not valid JSON'];
  }
  const faults = [];
  const { include = [], exclude = [] } = rule.conditions?.ref_name || {};
  if (rule.target !== 'branch' || !(include.includes('refs/heads/main') || include.includes('~DEFAULT_BRANCH')) || exclude.length) faults.push('the rule is not for the main branch');
  if (rule.enforcement !== 'active') faults.push('the rule is not switched on (enforcement: ' + rule.enforcement + ')');
  if (!Array.isArray(rule.bypass_actors) || rule.bypass_actors.length) faults.push('the rule lets someone merge without waiting');
  const required = (rule.rules || []).filter((entry) => entry.type === 'required_status_checks').flatMap((entry) => entry.parameters?.required_status_checks || []);
  if (required.length !== 1) return [...faults, 'the rule should wait for exactly one check, and names ' + required.length];
  const context = required[0].context;
  if (required[0].integration_id !== 15368) faults.push('the rule should take the answer from GitHub Actions only (integration_id 15368)');
  const named = Object.entries(workflows).flatMap(([file, text]) => jobsOf(text).filter((job) => job.name === context).map((job) => [file, job]));
  if (!named.length) return [...faults, 'no job is named "' + context + '", the check the rule waits for, so no pull request could be merged'];
  if (named.length > 1) return [...faults, 'more than one job is named "' + context + '" (' + named.map(([file, job]) => file + ': ' + job.id).join(', ') + '), and the rule cannot tell them apart'];
  const [file, gate] = named[0];
  const filter = pullRequestFilter(workflows[file]);
  if (!filter) faults.push(file + ' does not run for pull requests');
  else if (filter.some((line) => /^\s*(paths|paths-ignore|branches-ignore):/.test(line)) || (filter.some((line) => /^\s*branches:/.test(line)) && !/\bmain\b/.test(filter.join('\n')))) {
    faults.push(file + ' would leave some pull requests into main without an answer, and those could never be merged');
  }
  if (!/^(\$\{\{\s*)?always\(\)(\s*\}\})?$/.test(gate.when || '')) faults.push('"' + context + '" must run whatever happened before it (if: always()), because GitHub counts a skipped job as passed');
  if (!gate.needs.length) faults.push('"' + context + '" waits for no other job');
  if (gate.needs.some((id) => !gate.text.includes('needs.' + id + '.result')) || !/\bexit 1\b/.test(gate.text)) faults.push('"' + context + '" must fail unless ' + (gate.needs.join(', ') || 'the checks') + ' succeeded');
  if (/^\s*continue-on-error:\s*true\b/m.test(workflows[file])) faults.push(file + ' lets a failed step or job count as passed (continue-on-error)');
  return faults;
};
const rulePath = '.github/main-branch-rule.json';
const workflows = Object.fromEntries(
  readdirSync(join(root, '.github/workflows'))
    .filter((name) => /\.ya?ml$/.test(name))
    .sort()
    .map((name) => [name, read('.github/workflows/' + name)]),
);
const gate = existsSync(join(root, rulePath)) ? gateFaults(read(rulePath), workflows) : [rulePath + ' is missing'];
check('the rule on main waits for a job that answers every pull request and fails when a check fails (' + Object.keys(workflows).length + ' workflows read)', !gate.length, gate.join('; '));
// The same questions on a made-up rule and workflow, each weakened in one way.
const madeUpRule = { target: 'branch', enforcement: 'active', conditions: { ref_name: { include: ['refs/heads/main'], exclude: [] } }, rules: [{ type: 'required_status_checks', parameters: { required_status_checks: [{ context: 'Ready?', integration_id: 15368 }], strict_required_status_checks_policy: false } }], bypass_actors: [] };
const madeUpWorkflow = ['name: Check', 'on:', '  pull_request:', '    branches: [main]', 'jobs:', '  checks:', '    runs-on: ubuntu-latest', '    steps:', '      - run: node check.mjs', '  result:', '    name: Ready?', '    needs: checks', '    if: always()', '    runs-on: ubuntu-latest', '    steps:', '      - run: |', '          if [ "${{ needs.checks.result }}" != "success" ]; then exit 1; fi', ''].join('\n');
const gateOf = (workflow, change = () => {}, more = {}) => {
  const rule = structuredClone(madeUpRule);
  change(rule);
  return gateFaults(JSON.stringify(rule), { 'check.yml': workflow, ...more });
};
check('a made-up rule and workflow that fit together pass', !gateOf(madeUpWorkflow).length, gateOf(madeUpWorkflow).join('; '));
const weakened = {
  'the job renamed': madeUpWorkflow.replace('name: Ready?', 'name: All good?'),
  'the job skipped after a failure': madeUpWorkflow.replace('    if: always()\n', ''),
  'the job run only when the checks passed': madeUpWorkflow.replace('if: always()', 'if: success()'),
  'the job waiting for nothing': madeUpWorkflow.replace('    needs: checks\n', ''),
  'the job never failing': madeUpWorkflow.replace('exit 1', 'echo failed'),
  'only some pull requests checked': madeUpWorkflow.replace('    branches: [main]', "    branches: [main]\n    paths: ['dist/**']"),
  'pull requests into main not checked': madeUpWorkflow.replace('branches: [main]', 'branches: [next]'),
  'a failed check counted as passed': madeUpWorkflow.replace('      - run: node check.mjs', '      - run: node check.mjs\n        continue-on-error: true'),
};
const unnoticed = Object.entries(weakened)
  .filter(([, text]) => text === madeUpWorkflow || !gateOf(text).length)
  .map(([name]) => name);
check('each way of weakening that job is reported (' + Object.keys(weakened).length + ' tried)', !unnoticed.length, unnoticed.join('; '));
check('a second job with the same name is reported', gateOf(madeUpWorkflow, undefined, { 'other.yml': madeUpWorkflow }).some((fault) => fault.includes('more than one job')));
const loosened = {
  'switched off': (rule) => (rule.enforcement = 'disabled'),
  'someone allowed to skip it': (rule) => rule.bypass_actors.push({ actor_id: 5, actor_type: 'RepositoryRole', bypass_mode: 'always' }),
  'aimed at another branch': (rule) => (rule.conditions.ref_name.include = ['refs/heads/next']),
  'main left out': (rule) => (rule.conditions.ref_name.exclude = ['refs/heads/main']),
  'waiting for no check': (rule) => (rule.rules = []),
  'answered by any app': (rule) => delete rule.rules[0].parameters.required_status_checks[0].integration_id,
};
const unnoticedRules = Object.entries(loosened)
  .filter(([, change]) => !gateOf(madeUpWorkflow, change).length)
  .map(([name]) => name);
check('each way of loosening the rule file is reported (' + Object.keys(loosened).length + ' tried)', !unnoticedRules.length, unnoticedRules.join('; '));
check('a rule file that cannot be read is reported', gateFaults('{', { 'check.yml': madeUpWorkflow }).length === 1);

// A late deployment may only publish the commit that still heads main. Unreadable refs
// and temporary Cloudflare failures must cause a retry, never a successful credential skip.
const release = 'a'.repeat(64), newer = 'b'.repeat(64);
check('only the current release is eligible to publish', currentRelease(release, release + '\trefs/heads/main\n') && !currentRelease(release, newer + '\trefs/heads/main\n'));
check('an absent or unexpected release ref fails the lookup', ['', release + '\trefs/heads/draft', 'malformed\trefs/heads/main'].every(ref => throws(() => currentRelease(release, ref))));
const activeToken = '{"success":true,"result":{"status":"active"}}';
const invalidToken = '{"success":false,"errors":[{"message":"Invalid API Token"}]}';
check('Cloudflare verification distinguishes an active or rejected token from an inconclusive answer',
  tokenState(200, activeToken) === 'active' && tokenState(400, invalidToken) === 'rejected' &&
  tokenState(200, activeToken.replace('active', 'expired')) === 'rejected' &&
  [0, 408, 429, 500, 503].every(status => tokenState(status, invalidToken) === 'unknown') &&
  tokenState(401, 'temporarily unavailable') === 'unknown' && tokenState(200, '{}') === 'unknown');

// A valid older service worker can have the same generated version as the new one.
const expectedWorker = Buffer.from(worker), olderWorker = Buffer.from(worker + '// different handler\n');
let reads = 0, delays = 0;
const arrived = await waitForServiceWorker(expectedWorker, () => new Response(++reads === 1 ? olderWorker : expectedWorker), () => { delays++; });
check('live verification waits for the full worker even when the older one has the same version', !arrived.problem && reads === 2 && delays === 1);
const stale = await waitForServiceWorker(expectedWorker, () => new Response(olderWorker), () => {});
check('a persistently different worker with the same version fails live verification', Boolean(stale.problem) && stale.bytes.equals(olderWorker));

// Exercise link-audit responses offline, including method fallback and disposal of unread bodies.
const linkCases = [
  { head: 200, expected: 'ok' },
  { head: 403, get: 200, expected: 'ok' },
  { head: 403, get: 403, expected: 'refused 403' },
  { head: 403, challengeOn: 'HEAD', expected: 'challenge 403' },
  { head: 405, get: 200, challengeOn: 'GET', expected: 'challenge 200' },
  { head: 429, expected: 'rate limited 429' },
  { head: 405, get: 404, expected: 'missing 404' },
  { head: 405, get: 410, expected: 'missing 410' },
  { head: 405, get: 503, expected: 'server error 503' },
  { head: 405, get: 400, expected: 'HTTP error 400' },
];
for (const { head, get, challengeOn, expected } of linkCases) {
  const methods = [];
  let cancelled = false;
  const result = await checkLink('https://example.invalid/', (_url, { method }) => {
    methods.push(method);
    const body = method === 'GET' ? new ReadableStream({ cancel() { cancelled = true; } }) : null;
    const headers = method === challengeOn ? { 'cf-mitigated': 'challenge' } : {};
    return new Response(body, { status: method === 'HEAD' ? head : get, headers });
  });
  const attempted = methods.join(',') === (get ? 'HEAD,GET' : 'HEAD');
  check('link audit reports ' + expected + ' after ' + (get ? 'HEAD and GET' : 'HEAD'),
    result === expected && attempted && cancelled === Boolean(get), result + ' via ' + methods.join(','));
}
const timedOutLink = await checkLink('https://example.invalid/', () => { throw new DOMException('timed out', 'AbortError'); });
check('a timed-out link still needs attention', timedOutLink === 'no answer (timed out)', timedOutLink);

// Even the readiness probe must stay away from a different instance on an explicitly chosen port.
let requests = 0, occupiedRun;
const occupied = createServer((_request, response) => {
  requests++;
  response.end('{}');
  occupiedRun.kill();
});
await new Promise((done) => occupied.listen(0, done));
const occupiedCode = await new Promise((done) => {
  occupiedRun = spawn(process.execPath, ['tools/check-all.mjs', 'live-local', '--no-build', '--port', String(occupied.address().port)], { cwd: root, stdio: 'ignore' });
  occupiedRun.once('close', done);
  occupiedRun.once('error', () => done(null));
});
await new Promise((done) => occupied.close(done));
check('an occupied test port fails without contacting the existing server', occupiedCode === 2 && requests === 0);

console.log('problems:', problems);
process.exit(problems ? 1 : 0);
