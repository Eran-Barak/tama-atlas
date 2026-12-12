#!/usr/bin/env node
// Checks every outside link in the guide:   node tools/check-links.mjs
// Add --quick to test the 40-odd source links plus a sample of the character links.
// Needs Node 18 or newer and an internet connection. Takes a few minutes for the full run.
import { readFileSync, readdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { runInNewContext } from 'node:vm';
import { checkLink } from './link-response.mjs';

const quick = process.argv.includes('--quick');
const dist = join(dirname(fileURLToPath(import.meta.url)), '..', 'dist');
const found = new Map();
for (const name of readdirSync(dist).filter(name => /\.(js|html|css)$/.test(name) && name !== 'sw.js')) {
  for (const line of readFileSync(join(dist, name), 'utf8').split('\n')) {
    const comment = /^\s*(?:\/\/|\/\*|\*)/.test(line);
    for (const match of line.matchAll(/https?:\/\/[^\s'"<>)\\]+/g)) {
      // Prose references can end a sentence or precede a comma. Keep literal URL characters in page data.
      const url = comment ? match[0].replace(/[.,;:]+$/, '') : match[0];
      if (url.endsWith('/images/') || url.includes('sitemaps.org') || url.includes('w3.org')) continue; // prefixes and schema names, not pages
      if (!found.has(url)) found.set(url, name);
    }
  }
}
// The guide constructs chart links from its fields and shell overviews. Check the same
// destinations as the chart buttons, including images whose URL never occurs as a literal.
const chartUrls = runInNewContext(
  readFileSync(join(dist, 'meta.js'), 'utf8') +
  '\n[...new Set([...MODELS.flatMap(model => model.fields), ...Object.values(OVERVIEW_CHARTS)])].map(chartImageUrl)',
);
for (const url of chartUrls) found.set(url, 'meta.js');

const isProfile = url => /\/paradise\/character\/\d+\/$/.test(url);
const isSprite = url => url.includes('spriters-resource.com') && url.includes('/asset/');
let urls = [...found.keys()];
if (quick) {
  const sample = list => list.filter((_, i) => i % Math.ceil(list.length / 6) === 0);
  urls = [...urls.filter(url => !isProfile(url) && !isSprite(url)), ...sample(urls.filter(isProfile)), ...sample(urls.filter(isSprite))];
}

console.log('Checking ' + urls.length + ' links' + (quick ? ' (quick run)' : '') + '…');
const results = [];
let next = 0;
async function worker() {
  while (next < urls.length) {
    const url = urls[next++];
    const result = await checkLink(url);
    results.push([result, url]);
    if (result !== 'ok') console.log(result.padEnd(24) + url + '   [' + found.get(url) + ']');
  }
}
await Promise.all(Array.from({ length: 6 }, worker));
const count = word => results.filter(([result]) => result.startsWith(word)).length;
const refused = count('refused'), challenged = count('challenge'), limited = count('rate limited');
const missing = count('missing'), serverErrors = count('server error'), otherErrors = count('HTTP error'), noAnswer = count('no answer');
const needsAttention = missing + serverErrors + otherErrors + noAnswer;
console.log('\n' + count('ok') + ' fine, ' + (refused + challenged + limited) + ' require a manual check (' +
  refused + ' access refused, ' + challenged + ' challenges, ' + limited + ' rate limited), ' +
  needsAttention + ' need attention (' + missing + ' missing, ' + serverErrors + ' server errors, ' +
  otherErrors + ' other HTTP errors, ' + noAnswer + ' no answer).');
process.exitCode = needsAttention ? 1 : 0;
