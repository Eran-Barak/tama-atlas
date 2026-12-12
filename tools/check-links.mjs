#!/usr/bin/env node
// Checks every outside link in the guide:   node tools/check-links.mjs
// Add --quick to test the 40-odd source links plus a sample of the character links.
// Needs Node 18 or newer and an internet connection. Takes a few minutes for the full run.
import { readFileSync, readdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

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
const isProfile = url => /\/paradise\/character\/\d+\/$/.test(url);
const isSprite = url => url.includes('spriters-resource.com') && url.includes('/asset/');
let urls = [...found.keys()];
if (quick) {
  const sample = list => list.filter((_, i) => i % Math.ceil(list.length / 6) === 0);
  urls = [...urls.filter(url => !isProfile(url) && !isSprite(url)), ...sample(urls.filter(isProfile)), ...sample(urls.filter(isSprite))];
}

async function request(url, method) {
  const stop = new AbortController();
  const timer = setTimeout(() => stop.abort(), 20000);
  try {
    const response = await fetch(url, { method, redirect: 'follow', signal: stop.signal, headers: { 'user-agent': 'Mozilla/5.0 (link check for a fan guide)' } });
    return response.status;
  } finally { clearTimeout(timer); }
}
async function check(url) {
  try {
    let status = await request(url, 'HEAD');
    if (status >= 400) status = await request(url, 'GET');
    if (status < 400) return 'ok';
    if ([401, 403, 429].includes(status)) return 'refused ' + status; // the site blocks scripts; open it by hand
    return 'broken ' + status;
  } catch (error) {
    return 'no answer (' + (error.name === 'AbortError' ? 'timed out' : error.cause?.code || error.message) + ')';
  }
}

console.log('Checking ' + urls.length + ' links' + (quick ? ' (quick run)' : '') + '…');
const results = [];
let next = 0;
async function worker() {
  while (next < urls.length) {
    const url = urls[next++];
    const result = await check(url);
    results.push([result, url]);
    if (result !== 'ok') console.log(result.padEnd(24) + url + '   [' + found.get(url) + ']');
  }
}
await Promise.all(Array.from({ length: 6 }, worker));
const count = word => results.filter(([result]) => result.startsWith(word)).length;
console.log('\n' + count('ok') + ' fine, ' + count('refused') + ' refused the check (open these by hand), ' + (count('broken') + count('no answer')) + ' need attention.');
process.exit(count('broken') + count('no answer') ? 1 : 0);
