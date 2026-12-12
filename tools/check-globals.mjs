#!/usr/bin/env node
// Shared-names check:   node tools/check-globals.mjs
//
// The site's scripts are classic scripts, so every top-level function, const, let, var and class lands in one
// global scope. Two scripts that declare the same name either stop the later script (a const or let twice) or,
// for two functions, let the later one quietly replace the earlier: on December 11, 2026 card.js's paintCard
// replaced Memory match's, and its cards stopped turning over. This reads every script in dist/ (the pages'
// own and the simulators the hub loads on demand) and fails on a name declared at the top level of two files.
// Ends with "problems: 0" when all is well.
import { readFileSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const dist = join(dirname(fileURLToPath(import.meta.url)), '..', 'dist');
// The service worker runs on its own, outside the pages.
const own = new Set(['sw.js']);
const files = readdirSync(dist).filter((name) => name.endsWith('.js') && !own.has(name)).sort();
const where = new Map();
for (const file of files) {
  const text = readFileSync(join(dist, file), 'utf8');
  const seen = new Set();
  // The scripts keep their top-level declarations at the start of a line (two-space indentation inside blocks).
  for (const [, , name] of text.matchAll(/^(?:async\s+)?(function\*?|const|let|var|class)\s+([A-Za-z_$][\w$]*)/gm)) {
    if (seen.has(name)) continue;
    seen.add(name);
    where.set(name, [...(where.get(name) || []), file]);
  }
}
let problems = 0;
for (const [name, list] of where) {
  if (list.length < 2) continue;
  problems++;
  console.log('PROBLEM  ' + name + ' is declared at the top level of ' + list.join(' and ') + '; rename one of them');
}
console.log('ok       ' + files.length + ' scripts, ' + where.size + ' top-level names');
console.log('problems: ' + problems);
process.exit(problems ? 1 : 0);
