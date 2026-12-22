import { readdir, readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import path from 'node:path';

const MIME_TYPES: Record<string, string> = {
  '.css': 'text/css; charset=utf-8',
  '.html': 'text/html; charset=utf-8',
  '.ico': 'image/x-icon',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.txt': 'text/plain; charset=utf-8',
  '.webp': 'image/webp',
  '.woff2': 'font/woff2',
  '.xml': 'application/xml; charset=utf-8',
};

const rootArg = process.argv[2] ?? 'apps/docs/out';
const portArg = Number(process.argv[3] ?? '4173');
const rootDir = path.resolve(rootArg);

function toPosixRoute(relativePath: string): string {
  const posix = relativePath.split(path.sep).join('/');
  return posix.startsWith('/') ? posix : `/${posix}`;
}

async function buildStaticRouteMap(dir: string): Promise<Map<string, string>> {
  const routeMap = new Map<string, string>();

  async function walk(currentDir: string): Promise<void> {
    const entries = await readdir(currentDir, { withFileTypes: true });
    for (const entry of entries) {
      const fullPath = path.join(currentDir, entry.name);
      if (entry.isDirectory()) {
        await walk(fullPath);
        continue;
      }
      if (!entry.isFile()) {
        continue;
      }

      const relPath = path.relative(dir, fullPath);
      const route = toPosixRoute(relPath);
      routeMap.set(route, fullPath);

      if (path.basename(fullPath) === 'index.html') {
        const relDir = path.dirname(relPath);
        if (relDir === '.') {
          routeMap.set('/', fullPath);
        } else {
          const dirRoute = toPosixRoute(relDir).replace(/\/+$/, '');
          routeMap.set(dirRoute, fullPath);
          routeMap.set(`${dirRoute}/`, fullPath);
        }
      }
    }
  }

  await walk(dir);
  return routeMap;
}

const routeMap = await buildStaticRouteMap(rootDir);

const server = createServer((req, res) => {
  void (async () => {
    let pathname: string;
    try {
      const parsed = new URL(req.url ?? '/', 'http://127.0.0.1');
      pathname = decodeURIComponent(parsed.pathname);
    } catch {
      res.writeHead(400, { 'content-type': 'text/plain; charset=utf-8' });
      res.end('Bad request');
      return;
    }

    const filePath = routeMap.get(pathname);
    if (!filePath) {
      res.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' });
      res.end('Not found');
      return;
    }

    const body = await readFile(filePath);
    const ext = path.extname(filePath).toLowerCase();
    res.writeHead(200, { 'content-type': MIME_TYPES[ext] ?? 'application/octet-stream' });
    res.end(body);
  })();
});

server.listen(portArg, '127.0.0.1', () => {
  console.log(
    `Serving ${routeMap.size} static routes from ${rootDir} on http://127.0.0.1:${portArg}`
  );
});
