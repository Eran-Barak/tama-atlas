#!/usr/bin/env node
// Run this after you change anything in dist/:   node tools/build-offline.mjs
// It does four things:
// 1. Stops, before writing anything, if a file in dist/ still holds a merge collision or a script that no browser
//    could read (tools/build-guard.mjs). The publishing workflow runs this build first, so such a site is never
//    uploaded. Two collisions are settled here instead, because this build writes those parts afresh: the
//    generated lines of dist/sw.js (step 3) and the whole of dist/dark.css (step 2).
// 2. Rebuilds dist/dark.css, the dark theme, from the light stylesheets (tools/build-dark.mjs).
// 3. Refreshes dist/sw.js with a new version stamp and the current file lists,
//    so returning visitors get your update instead of an old saved copy.
// 4. When anything changed, puts today's date in the footer ("Updated …") and in sitemap.xml.
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative, dirname, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { conflictLines, generatedCounts, isText, scriptFault, settleGenerated } from './build-guard.mjs';

const dist = join(dirname(fileURLToPath(import.meta.url)), '..', 'dist');
const walk = dir => readdirSync(dir).flatMap(name => {
  const path = join(dir, name);
  return statSync(path).isDirectory() ? walk(path) : [path];
});
const listed = () => walk(dist).map(path => relative(dist, path).split(sep).join('/')).filter(path => path !== 'sw.js').sort();

// Two branches that both changed the site collide on sw.js's generated lines. Those are rewritten below, so that
// collision is settled by building. Anything else left over from a merge, or a script with a syntax error, stops here.
const stop = problems => {
  console.error('The build stopped, and nothing was written:\n  ' + problems.join('\n  '));
  // On GitHub, one note on the run's page, so the cause can be read on a phone without opening the log.
  if (process.env.GITHUB_ACTIONS) console.log('::error title=The build stopped, so nothing new was published::' + problems.join(' ').replace(/%/g, '%25').replace(/\r?\n/g, ' ').slice(0, 900));
  process.exit(1);
};
let sw = readFileSync(join(dist, 'sw.js'), 'utf8');
try {
  const settled = settleGenerated(sw);
  if (settled !== sw) console.log('sw.js: a merge collision on its generated lines was settled by rebuilding them');
  sw = settled;
} catch (err) {
  stop([err.message]);
}
const faults = [];
// dark.css is left out: it is made afresh below, whatever it holds now.
for (const path of listed().filter(isText).filter(path => path !== 'dark.css')) {
  const text = readFileSync(join(dist, path), 'utf8');
  const marks = conflictLines(text);
  if (marks.length) faults.push('dist/' + path + ' still has merge conflict markers (line ' + marks.slice(0, 4).join(', ') + '). Keep one version of each part and remove the marker lines.');
  else if (path.endsWith('.js')) {
    const fault = scriptFault(text, 'dist/' + path);
    if (fault) faults.push('dist/' + path + ' cannot be read as a script: ' + fault);
  }
}
if (faults.length) stop(faults);

await import('./build-dark.mjs');
const files = listed();

// The footer's "Updated …" date and the sitemap's lastmod follow the content: when anything else in dist/ has
// changed since the last build, both get today's date (US Eastern, the owner's time). The dates themselves are
// left out of the version, so stamping them is not a change of its own.
const FOOTER_DATE = /Updated [A-Z][a-z]+ \d{1,2}, \d{4}/;
const LASTMOD = /<lastmod>\d{4}-\d{2}-\d{2}<\/lastmod>/;
const steady = (path, bytes) =>
  path === 'index.html' ? bytes.toString('utf8').replace(FOOTER_DATE, 'Updated') :
  path === 'sitemap.xml' ? bytes.toString('utf8').replace(LASTMOD, '<lastmod></lastmod>') : bytes;

const hash = createHash('sha256');
for (const path of files) { hash.update(path); hash.update(steady(path, readFileSync(join(dist, path)))); }
const version = 'tama-atlas-' + hash.digest('hex').slice(0, 12);

const stamp = (path, pattern, text) => {
  const before = readFileSync(join(dist, path), 'utf8');
  if (!pattern.test(before)) throw new Error('Could not find the date in dist/' + path);
  writeFileSync(join(dist, path), before.replace(pattern, text));
};
const lastVersion = (sw.match(/^const VERSION="([^"]*)";$/m) || [])[1];
if (lastVersion !== version) {
  const now = new Date(), zone = { timeZone: 'America/New_York' };
  const day = new Intl.DateTimeFormat('en-US', { ...zone, month: 'long', day: 'numeric', year: 'numeric' }).format(now);
  const iso = new Intl.DateTimeFormat('en-CA', { ...zone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(now);
  stamp('index.html', FOOTER_DATE, 'Updated ' + day);
  stamp('sitemap.xml', LASTMOD, '<lastmod>' + iso + '</lastmod>');
  console.log('Updated date: ' + day);
}

// Pages, scripts and fonts are saved up front. Small art is saved in the background.
// The social card is saved only when someone opens it.
const notSaved = /^(robots\.txt|sitemap\.xml|404\.html|_headers)$/;
const shell = ['./', ...files.filter(path => !path.startsWith('art/') && !notSaved.test(path))];
// art/sim/ is the hook for simulator sprite packs carried by the site (see HANDOFF.md). It is fetched only when a simulator opens.
const art = files.filter(path => path.startsWith('art/') && !path.startsWith('art/sim/') && path !== 'art/social-card.png');

const swap = (name, value) => {
  const line = new RegExp('^const ' + name + '=.*;$', 'm');
  if (!line.test(sw)) throw new Error('Could not find "const ' + name + '=" in dist/sw.js');
  sw = sw.replace(line, () => 'const ' + name + '=' + JSON.stringify(value) + ';');
};
swap('VERSION', version);
swap('SHELL', shell);
swap('ART', art);
// The service worker is the one file a browser keeps using after a visit, so it is read back before it is written:
// one of each generated line, and a script that parses.
const counts = generatedCounts(sw);
const extra = Object.entries(counts).filter(([, count]) => count !== 1).map(([name, count]) => 'const ' + name + '= appears ' + count + ' times');
const unreadable = scriptFault(sw, 'dist/sw.js');
if (extra.length || unreadable) stop(['dist/sw.js would not work: ' + [...extra, unreadable].filter(Boolean).join('; ') + '. It was left as it was.']);
writeFileSync(join(dist, 'sw.js'), sw);
console.log('sw.js updated: ' + version + ' (' + shell.length + ' core files, ' + art.length + ' art files)');
