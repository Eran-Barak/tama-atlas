#!/usr/bin/env node
// Checks the lists behind the Codes page (dist/codes-data.js):   node tools/check-codes.mjs
// Run it after adding or changing a code. Needs nothing but Node, and takes a second.
//
// It reports a problem when
// - a Lab code is not eight characters from 0-9 and A-Z without I and O, or has no letter in it;
// - a Lab code names a character the guide does not have, or a character or code appears twice;
// - a shop code is not eight digits or appears twice, or its name, price or type is not usable;
// - a shop row uses an option the page does not know, or names a picture that is not in dist/art/shop/;
// - a type has no icon in dist/index.html, or no filter button shows it.
// It cannot tell whether a code works on a device. Ends with "problems: 0" when all is well.
import { readFileSync, existsSync } from 'node:fs';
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

// ---- Shop codes: [code, name, price, type, options]
const OPTIONS = ['neon', 'also', 'note', 'img'];
for (const row of SHOP_CODES) {
  const [code, name, price, type, extra = {}] = row;
  const what = 'Shop code ' + code + ' (' + name + ')';
  if (row.length < 4 || row.length > 5) bad('Shop row should be [code, name, price, type, options]: ' + JSON.stringify(row));
  if (!/^[0-9]{8}$/.test(String(code)) || typeof code !== 'string') bad(what + ' should be eight digits, written in quotes');
  if (typeof name !== 'string' || !name.trim() || name !== name.trim()) bad(what + ' needs a name with no spaces at either end');
  if (!Number.isInteger(price) || price <= 0) bad(what + ' needs a price in Gotchi Points, a whole number above 0: ' + price);
  if (!Object.hasOwn(CODE_TYPES, type)) bad(what + ' has the unknown type "' + type + '"');
  if (typeof extra !== 'object' || extra === null) bad(what + ': the options should be written as { ... }');
  else {
    for (const key of Object.keys(extra)) if (!OPTIONS.includes(key)) bad(what + ' has the unknown option "' + key + '"');
    if ('also' in extra && (!Object.hasOwn(CODE_TYPES, extra.also) || extra.also === type)) bad(what + ': "also" should be a second, different type');
    if ('note' in extra && (typeof extra.note !== 'string' || !extra.note.trim())) bad(what + ': "note" should be a short line of text');
    if ('neon' in extra && extra.neon !== true) bad(what + ': "neon" should be true or left out');
    if ('img' in extra && (!/^[a-z0-9-]+$/.test(extra.img) || !existsSync(join(dist, 'art', 'shop', extra.img + '.png'))))
      bad(what + ': no picture at dist/art/shop/' + extra.img + '.png');
  }
}
for (const code of twice(SHOP_CODES.map((r) => r[0]))) bad('shop code listed twice: ' + code);
for (const code of SHOP_CODES.map((r) => r[0]).filter((c) => LAB_CODES.some((r) => r[1] === c))) bad('code is in both lists: ' + code);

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
