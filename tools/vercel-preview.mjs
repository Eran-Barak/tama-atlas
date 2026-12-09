#!/usr/bin/env node
// Prepares the site for a private preview on Vercel:   node tools/vercel-preview.mjs <empty folder>
// Used by .github/workflows/preview.yml on each pull request. Nothing here reaches tamaatlas.com.
//
// The folder gets an exact copy of dist/, so the preview shows the files that merging would publish.
// Cloudflare reads its headers from dist/_headers; Vercel reads them from vercel.json, so the rules are
// copied there and _headers is left out. vercel.json also tells Vercel to serve the files as they are,
// with no install or build, and asks search engines to skip the preview.
// Accounts and device sync run in the Cloudflare Worker (worker/), which a preview does not have: there
// /api/ answers "not found" and the site says the server did not answer. A preview never reaches the
// live accounts.
import { cpSync, existsSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, isAbsolute, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const site = join(root, 'dist');
const out = process.argv[2] ? resolve(process.argv[2]) : '';
const inside = (folder) => {
  const rel = relative(folder, out);
  return !rel || (!rel.startsWith('..') && !isAbsolute(rel));
};
if (!out) {
  console.error('Usage: node tools/vercel-preview.mjs <empty folder>');
  process.exit(2);
}
if (inside(site) || inside(join(root, '.git'))) {
  console.error('Choose a folder outside dist/ and .git/: ' + out);
  process.exit(2);
}
if (existsSync(out) && readdirSync(out).length) {
  console.error('The folder is not empty: ' + out);
  process.exit(2);
}

// Cloudflare's _headers: a line that starts at the margin is a path, where "*" stands for anything; the
// indented "Name: value" lines under it are its headers; "#" starts a comment. Vercel writes "*" as "(.*)".
// Anything else Cloudflare allows (other placeholders, whole addresses, removing a header with "!") stops
// the script, so that a new kind of rule is translated on purpose rather than lost from the preview.
function headerRules(text) {
  const rules = [];
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.replace(/\s+$/, '');
    if (!line.trim() || line.trim().startsWith('#')) continue;
    if (!/^\s/.test(line)) {
      if (!/^\/[A-Za-z0-9._/*-]*$/.test(line)) throw new Error('dist/_headers has a path this script cannot copy: ' + line);
      rules.push({ source: line.replace(/\*/g, '(.*)'), headers: [] });
      continue;
    }
    const at = line.indexOf(':');
    if (!rules.length || at < 1 || line.trim().startsWith('!')) throw new Error('dist/_headers has a line this script cannot copy: ' + line.trim());
    rules[rules.length - 1].headers.push({ key: line.slice(0, at).trim(), value: line.slice(at + 1).trim() });
  }
  return rules.filter((rule) => rule.headers.length);
}

const rules = headerRules(readFileSync(join(site, '_headers'), 'utf8'));
cpSync(site, out, { recursive: true });
rmSync(join(out, '_headers'));
const config = {
  $schema: 'https://openapi.vercel.sh/vercel.json',
  framework: null,
  installCommand: '',
  outputDirectory: '.',
  headers: [...rules, { source: '/(.*)', headers: [{ key: 'X-Robots-Tag', value: 'noindex' }] }],
};
writeFileSync(join(out, 'vercel.json'), JSON.stringify(config, null, 2) + '\n');
const count = (folder) => readdirSync(folder, { withFileTypes: true }).reduce((n, entry) => n + (entry.isDirectory() ? count(join(folder, entry.name)) : 1), 0);
console.log('Preview folder: ' + out);
console.log(count(out) + ' files, ' + rules.length + ' header rules from dist/_headers');
