#!/usr/bin/env node
// Run this after you change anything in dist/:   node tools/build-offline.mjs
// It does three things:
// 1. Rebuilds dist/dark.css, the dark theme, from the light stylesheets (tools/build-dark.mjs).
// 2. Refreshes dist/sw.js with a new version stamp and the current file lists,
//    so returning visitors get your update instead of an old saved copy.
// 3. When anything changed, puts today's date in the footer ("Updated …") and in sitemap.xml.
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative, dirname, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const dist = join(dirname(fileURLToPath(import.meta.url)), '..', 'dist');
await import('./build-dark.mjs');
const walk = dir => readdirSync(dir).flatMap(name => {
  const path = join(dir, name);
  return statSync(path).isDirectory() ? walk(path) : [path];
});
const files = walk(dist).map(path => relative(dist, path).split(sep).join('/')).filter(path => path !== 'sw.js').sort();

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
const lastVersion = (readFileSync(join(dist, 'sw.js'), 'utf8').match(/^const VERSION="([^"]*)";$/m) || [])[1];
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

let sw = readFileSync(join(dist, 'sw.js'), 'utf8');
const swap = (name, value) => {
  const line = new RegExp('^const ' + name + '=.*;$', 'm');
  if (!line.test(sw)) throw new Error('Could not find "const ' + name + '=" in dist/sw.js');
  sw = sw.replace(line, () => 'const ' + name + '=' + JSON.stringify(value) + ';');
};
swap('VERSION', version);
swap('SHELL', shell);
swap('ART', art);
writeFileSync(join(dist, 'sw.js'), sw);
console.log('sw.js updated: ' + version + ' (' + shell.length + ' core files, ' + art.length + ' art files)');
