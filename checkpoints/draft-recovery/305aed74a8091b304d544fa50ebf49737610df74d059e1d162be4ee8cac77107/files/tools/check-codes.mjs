#!/usr/bin/env node
// Checks the lists behind the Codes page (dist/codes-data.js):   node tools/check-codes.mjs
// Run it after adding or changing a code. Needs nothing but Node, and takes a second.
//
// It reports a problem when
// - a Lab code is not eight characters from 0-9 and A-Z without I and O, or has no letter in it;
// - a Lab code names a character the guide does not have, or a character or code appears twice;
// - the shop-code list contains any rows;
// - a type has no icon in dist/index.html, or no filter button shows it.
// It cannot tell whether a code works on a device. Ends with "problems: 0" when all is well.
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';

const dist = join(dirname(fileURLToPath(import.meta.url)), '..', 'dist');
const read = (name) => readFileSync(join(dist, name), 'utf8');
const box = {};
vm.createContext(box);
vm.runInContext(read('data.js') + '\n' + read('codes-data.js') + '\nvar out = { ATLAS, LAB_CODES, SHOP_CODES, CODE_TYPES, CODE_FILTERS };', box);
const { ATLAS, LAB_CODES, SHOP_CODES, CODE_TYPES, CODE_FILTERS } = box.out;
const page = read('index.html');

let problems = 0;
const bad = (text) => {
  problems++;
  console.log('PROBLEM  ' + text);
};
const twice = (list) => [...new Set(list.filter((value, i) => list.indexOf(value) !== i))];

// ---- Lab codes: [character id, code]
for (const row of LAB_CODES) {
  const [id, code] = row;
  if (row.length !== 2) bad('Lab row should be [character id, code]: ' + JSON.stringify(row));
  if (!Object.hasOwn(ATLAS.names, id)) bad('Lab code ' + code + ' names "' + id + '", which is not a character id in data.js');
  if (!/^[0-9A-HJ-NP-Z]{8}$/.test(String(code))) bad('Lab code for ' + id + ' should be eight of 0-9 and A-Z without I and O (the page says no code uses them): ' + code);
  else if (!/[A-Z]/.test(code)) bad('Lab code for ' + id + ' has no letter. Is it a shop code? ' + code);
}
for (const id of twice(LAB_CODES.map((r) => r[0]))) bad('character listed twice in LAB_CODES: ' + id);
for (const code of twice(LAB_CODES.map((r) => r[1]))) bad('Lab code listed twice: ' + code);

// Keep the Shop tab hidden, as the owner decided in issue 1.
if (!Array.isArray(SHOP_CODES) || SHOP_CODES.length !== 0) bad('SHOP_CODES must be an empty list.');

// ---- Types, icons and filter buttons
for (const [type, entry] of Object.entries(CODE_TYPES)) {
  if (!Array.isArray(entry) || entry.length !== 3) bad('CODE_TYPES.' + type + ' should be [heading, label, icon]');
  else if (!page.includes('<symbol id="i-' + entry[2] + '"')) bad('CODE_TYPES.' + type + ' uses the icon "' + entry[2] + '", which is not in index.html');
  if (!/^[a-z]+$/.test(type)) bad('type names are small letters only: ' + type);
  if (!Object.entries(CODE_FILTERS).some(([id, f]) => id !== 'all' && f[1].includes(type))) bad('no filter button shows the type "' + type + '"');
}
for (const [id, entry] of Object.entries(CODE_FILTERS)) {
  if (!/^[a-z]+$/.test(id)) bad('filter names are small letters only: ' + id);
  for (const type of entry[1]) if (!Object.hasOwn(CODE_TYPES, type)) bad('CODE_FILTERS.' + id + ' lists the unknown type "' + type + '"');
}
if (!Object.hasOwn(CODE_FILTERS, 'all') || CODE_FILTERS.all[1].length !== Object.keys(CODE_TYPES).length) bad('CODE_FILTERS.all should list every type');
for (const icon of ['key', 'scope', 'bag']) if (!page.includes('<symbol id="i-' + icon + '"')) bad('the page icon "' + icon + '" is not in index.html');

console.log('Lab codes: ' + LAB_CODES.length + '   shop codes: ' + SHOP_CODES.length);
console.log('problems: ' + problems);
process.exit(problems ? 1 : 0);
