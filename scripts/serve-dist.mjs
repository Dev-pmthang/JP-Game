// Serves the production build from a subfolder, the way GitHub Pages serves a
// project site (https://<user>.github.io/<repository>/). Everything outside the
// subfolder answers 404, so a file requested by an absolute path fails here
// just as it would on the real host.
//
//   node scripts/serve-dist.mjs [--base /japanese-quiz-battle/] [--port 4174]
import { createReadStream, existsSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, resolve, sep } from 'node:path';

const argument = (name, fallback) => {
  const index = process.argv.indexOf(`--${name}`);
  return index >= 0 ? (process.argv[index + 1] ?? fallback) : fallback;
};

const base = `/${argument('base', 'japanese-quiz-battle').replace(/^\/+|\/+$/g, '')}/`;
const port = Number(argument('port', '4174'));
const dist = resolve(import.meta.dirname, '../dist');

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.woff2': 'font/woff2',
  '.csv': 'text/csv; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
  '.pdf': 'application/pdf',
};

if (!existsSync(resolve(dist, 'index.html'))) {
  console.error('There is no build in dist/. Run "npm run build" first.');
  process.exit(1);
}

createServer((request, response) => {
  const path = decodeURIComponent(new URL(request.url ?? '/', 'http://localhost').pathname);
  const inside = path.startsWith(base) ? path.slice(base.length) || 'index.html' : null;
  const file = inside === null ? null : resolve(dist, inside);

  // No file outside dist/, whatever the address contains.
  if (!file || !(file === dist || file.startsWith(dist + sep)) || !existsSync(file) || !statSync(file).isFile()) {
    response.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' }).end('Not found');
    return;
  }
  response.writeHead(200, { 'Content-Type': TYPES[extname(file)] ?? 'application/octet-stream' });
  createReadStream(file).pipe(response);
}).listen(port, () => {
  console.log(`Serving dist/ at http://localhost:${port}${base}`);
});
