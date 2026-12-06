#!/usr/bin/env node
// Run this after you change anything in dist/:   node tools/build-offline.mjs
// It does two things:
// 1. Rebuilds dist/dark.css, the dark theme, from the light stylesheets (tools/build-dark.mjs).
// 2. Refreshes dist/sw.js with a new version stamp and the current file lists,
//    so returning visitors get your update instead of an old saved copy.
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

const hash = createHash('sha256');
for (const path of files) { hash.update(path); hash.update(readFileSync(join(dist, path))); }
const version = 'tama-atlas-' + hash.digest('hex').slice(0, 12);

// Pages, scripts and fonts are saved up front. Small art is saved in the background.
// The large chart sheets and the social card are saved only when someone opens them.
const notSaved = /^(robots\.txt|sitemap\.xml|404\.html|_headers)$/;
const shell = ['./', ...files.filter(path => !path.startsWith('art/') && !notSaved.test(path))];
// art/sim/ is the hook for simulator sprite packs carried by the site (see HANDOFF.md). It is fetched only when a simulator opens.
const art = files.filter(path => path.startsWith('art/') && !path.startsWith('art/charts/') && !path.startsWith('art/play/reference/') && !path.startsWith('art/sim/') && path !== 'art/social-card.png');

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
