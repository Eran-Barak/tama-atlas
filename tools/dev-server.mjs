#!/usr/bin/env node
// A local copy of the site for testing:   node tools/dev-server.mjs [port]
// Serves dist/ and runs worker/index.js for /api/*, with device sync and accounts kept in memory
// (accounts in Node's built-in SQLite, see d1-local.mjs). Emails are not sent: the last one is kept
// and can be read at /__test/mail; /__test/reset empties the accounts (so repeated test runs do not
// trip the sign-up limit). Both addresses exist only in this test copy.
// Default port 8766. Nothing here is deployed.
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const { default: worker } = await import(join(root, 'worker', 'index.js'));
const port = Number(process.argv[2]) || 8766;
const types = {
  '.html': 'text/html',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.woff2': 'font/woff2',
  '.json': 'application/json',
  '.webmanifest': 'application/manifest+json',
  '.svg': 'image/svg+xml',
};
const { localD1 } = await import('./d1-local.mjs');
const store = new Map();
const mail = [];
const env = {
  DB: localD1(),
  EMAIL: { send: async (message) => (mail.push(message), { messageId: 'local-' + mail.length }) },
  SYNC: { get: async (key) => store.get(key) ?? null, put: async (key, value) => store.set(key, value), delete: async (key) => store.delete(key) },
  ASSETS: {
    fetch: async (request) => {
      let path = new URL(request.url).pathname;
      if (path.endsWith('/')) path += 'index.html';
      try {
        return new Response(await readFile(join(root, 'dist', path)), { headers: { 'content-type': types[extname(path)] || 'application/octet-stream' } });
      } catch {
        return new Response('Not found', { status: 404 });
      }
    },
  },
};
http
  .createServer(async (req, res) => {
    if (req.url === '/__test/reset') {
      for (const table of ['users', 'sessions', 'saves', 'resets', 'limits']) env.DB.raw.exec('DELETE FROM ' + table);
      mail.length = 0;
      res.writeHead(200, { 'content-type': 'application/json' });
      return res.end('{"ok":true}');
    }
    if (req.url === '/__test/mail') {
      res.writeHead(200, { 'content-type': 'application/json' });
      return res.end(JSON.stringify(mail[mail.length - 1] || null));
    }
    const chunks = [];
    for await (const chunk of req) chunks.push(chunk);
    const response = await worker.fetch(
      new Request('http://localhost:' + port + req.url, {
        method: req.method,
        headers: req.headers,
        body: ['GET', 'HEAD'].includes(req.method) ? undefined : Buffer.concat(chunks),
      }),
      env,
    );
    res.writeHead(response.status, Object.fromEntries(response.headers));
    res.end(Buffer.from(await response.arrayBuffer()));
  })
  .listen(port, () => {
    console.log('Tama Atlas test copy on http://localhost:' + port);
    process.send?.({ listening: port });
  });
