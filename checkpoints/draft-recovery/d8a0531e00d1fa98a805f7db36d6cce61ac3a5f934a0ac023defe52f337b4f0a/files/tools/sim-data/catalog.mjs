// Step 1: turn the sprite browser's catalog.js into plain data (catalog.json) without running it.
//     node tools/sim-data/catalog.mjs /path/to/Paradise-Sprite-Browser
import fs from 'node:fs';
const dir = process.argv[2] || process.env.PARADISE_SPRITES;
if (!dir) throw new Error('Give the folder of the unzipped Paradise Sprite Browser.');
const src = fs.readFileSync(dir + '/catalog.js', 'utf8');
const cat = JSON.parse(src.slice(src.indexOf('{'), src.lastIndexOf('}') + 1));
fs.writeFileSync(new URL('catalog.json', import.meta.url), JSON.stringify(cat));
console.log('catalog.json:', cat.records.length, 'sprite records from', Object.keys(cat.sources || {}).length || '?', 'collections');
