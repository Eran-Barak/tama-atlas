#!/usr/bin/env node
// Run once when you know your address:   node tools/set-domain.mjs example.com
// It writes the address into the page (canonical link and social preview),
// creates dist/sitemap.xml and points dist/robots.txt at it.
import { readFileSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const input = (process.argv[2] || '').trim().toLowerCase().replace(/^https?:\/\//, '').replace(/\/+$/, '');
if (!/^([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,}$/.test(input)) {
  console.error('Usage: node tools/set-domain.mjs example.com');
  process.exit(1);
}
const origin = 'https://' + input;
const dist = join(dirname(fileURLToPath(import.meta.url)), '..', 'dist');

let html = readFileSync(join(dist, 'index.html'), 'utf8');
html = html.replace(/\n<link rel="canonical"[^>]*>/g, '').replace(/\n<meta property="og:url"[^>]*>/g, '');
html = html.replace('<meta property="og:type"', '<link rel="canonical" href="' + origin + '/">\n<meta property="og:url" content="' + origin + '/">\n<meta property="og:type"');
html = html.replace(/(<meta (?:property="og:image"|name="twitter:image") content=")[^"]*art\/social-card\.png(">)/g, '$1' + origin + '/art/social-card.png$2');
if (!html.includes('<link rel="canonical" href="' + origin + '/">')) throw new Error('Could not place the canonical link in index.html');
writeFileSync(join(dist, 'index.html'), html);

const today = new Date().toISOString().slice(0, 10);
writeFileSync(join(dist, 'sitemap.xml'), '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n  <url><loc>' + origin + '/</loc><lastmod>' + today + '</lastmod></url>\n</urlset>\n');
writeFileSync(join(dist, 'robots.txt'), 'User-agent: *\nAllow: /\n\nSitemap: ' + origin + '/sitemap.xml\n');
console.log('Address set to ' + origin + '. Now run: node tools/build-offline.mjs');
