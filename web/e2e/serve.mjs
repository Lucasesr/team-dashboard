// Servidor estático mínimo para dist-web/, no caminho base /demos/team-dashboard/.
// Funciona como hospedagem estática: /rota/ vira rota/index.html.
import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';

const ROOT = process.env.SITE_DIR ?? join(import.meta.dirname, '..', '..', 'dist-web');
const BASE = '/demos/team-dashboard';
const PORT = Number(process.env.PORT ?? 4731);
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.json': 'application/json', '.txt': 'text/plain' };

createServer(async (req, res) => {
  const url = new URL(req.url ?? '/', 'http://x');
  if (!url.pathname.startsWith(BASE)) { res.writeHead(404).end('fora do caminho base'); return; }
  let rel = normalize(decodeURIComponent(url.pathname.slice(BASE.length)));
  if (rel.startsWith('..')) { res.writeHead(400).end(); return; }
  let file = join(ROOT, rel);
  try {
    const s = await stat(file);
    if (s.isDirectory()) file = join(file, 'index.html');
  } catch {
    if (!extname(rel)) file = join(ROOT, rel, 'index.html');
  }
  try {
    const body = await readFile(file);
    res.writeHead(200, { 'content-type': TYPES[extname(file)] ?? 'application/octet-stream' }).end(body);
  } catch {
    res.writeHead(404, { 'content-type': 'text/html; charset=utf-8' }).end('<h1>404</h1>');
  }
}).listen(PORT, '127.0.0.1', () => console.log(`preview em http://127.0.0.1:${PORT}${BASE}/`));
