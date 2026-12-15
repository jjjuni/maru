import http from 'node:http';
import type { AddressInfo } from 'node:net';
import path from 'node:path';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { createStore } from './store.ts';
import { attachSocket } from './socket.ts';

// The built client (`npm run build`), served in production. In dev the client runs on Vite instead.
const DIST = fileURLToPath(new URL('../../client/dist/', import.meta.url));
const TYPES: Record<string, string> = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon', '.woff2': 'font/woff2' };

// Static files from DIST, with SPA fallback to index.html.
async function serveStatic(req: http.IncomingMessage, res: http.ServerResponse) {
  try {
    const file = path.join(DIST, path.normalize(decodeURIComponent(new URL(req.url ?? '/', 'http://x').pathname)));
    if (!file.startsWith(DIST)) throw new Error('outside dist');
    const ext = path.extname(file);
    const data = await readFile(ext ? file : path.join(DIST, 'index.html'));
    res.writeHead(200, { 'Content-Type': TYPES[ext || '.html'] ?? 'application/octet-stream' }).end(data);
  } catch {
    res.writeHead(404).end();
  }
}

export async function start(port = 3000, { leaveGraceMs = 10_000 } = {}) {
  const store = createStore();
  const server = http.createServer((req, res) => {
    const m = req.url?.match(/^\/files\/([\w-]+)$/);
    if (!m) return void serveStatic(req, res);
    const f = store.getFile(m[1]);
    if (!f) return void res.writeHead(404).end();
    // Always download, never render: uploads are untrusted and share our origin.
    res.writeHead(200, {
      'Content-Type': 'application/octet-stream',
      'Content-Disposition': `attachment; filename*=UTF-8''${encodeURIComponent(f.name)}`,
      'X-Content-Type-Options': 'nosniff',
    });
    res.end(f.data);
  });
  const io = attachSocket(server, store, { leaveGraceMs });
  await new Promise<void>((r) => server.listen(port, r));
  return { server, io, port: (server.address() as AddressInfo).port, close: () => io.close() };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  // --port wins over PORT: dev pins 3000 (Vite proxies there) even if the environment sets PORT for something else.
  const { values } = parseArgs({ options: { port: { type: 'string' } } });
  const { port } = await start(Number(values.port ?? process.env.PORT) || 3000);
  console.log(`마루 서버 → http://localhost:${port}`);
}
