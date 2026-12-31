// Servidor local de desarrollo. Solo escucha en este PC.
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const raiz = fileURLToPath(new URL('./src/', import.meta.url));
const puerto = Number(process.env.PORT) || 4173;
const tipos = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8', '.svg': 'image/svg+xml',
  '.jpg': 'image/jpeg', '.json': 'application/json', '.bin': 'application/octet-stream', '.png': 'image/png',
};
// La página no puede conectarse a ningún otro sitio: las fotos no salen del PC.
// La misma política que usa el programa.
const csp = "default-src 'self'; img-src 'self' blob: data: http://foto.localhost; media-src 'self' blob: http://foto.localhost; connect-src 'self' blob: ipc: http://ipc.localhost http://foto.localhost; object-src 'none'; base-uri 'none'";

createServer(async (req, res) => {
  try {
    const ruta = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
    const archivo = normalize(join(raiz, ruta === '/' ? 'index.html' : ruta));
    const base = raiz.endsWith(sep) ? raiz : raiz + sep;
    if (!archivo.startsWith(base) || !tipos[extname(archivo)]) throw new Error('no permitido');
    const datos = await readFile(archivo);
    res.writeHead(200, {
      'Content-Type': tipos[extname(archivo)],
      'Cache-Control': 'no-store',
      'Content-Security-Policy': csp,
    });
    res.end(datos);
  } catch {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('No encontrado');
  }
}).listen(puerto, '127.0.0.1', () => console.log(`Aurora Aleli: http://localhost:${puerto}`));
