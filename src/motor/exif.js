// Datos de la toma dentro del archivo exportado. Nunca incluye la ubicación.
const fraccion = (v) => { if (v > 0 && v < 0.4) return [1, Math.round(1 / v)]; const d = Number.isInteger(v) ? 1 : 100; return [Math.round(v * d), d]; };
const utf16 = (t) => new Uint8Array(Uint16Array.from(`${t}\0`, (c) => c.charCodeAt(0)).buffer);
/** Autoría en XMP: a diferencia de EXIF, admite acentos sin dudas y la leen Lightroom, Photoshop y Windows. */
export function xmp(m) {
  if (m.xmp?.length) return m.xmp;      // el que ya traía el archivo manda: lleva palabras clave, título y estrellas
  const e = (t) => t.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  return new TextEncoder().encode(`<?xpacket begin="\ufeff" id="W5M0MpCehiHzreSzNTczkc9d"?><x:xmpmeta xmlns:x="adobe:ns:meta/"><rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#"><rdf:Description rdf:about="" xmlns:dc="http://purl.org/dc/elements/1.1/">${m.autor ? `<dc:creator><rdf:Seq><rdf:li>${e(m.autor)}</rdf:li></rdf:Seq></dc:creator>` : ''}${m.derechos ? `<dc:rights><rdf:Alt><rdf:li xml:lang="x-default">${e(m.derechos)}</rdf:li></rdf:Alt></dc:rights>` : ''}</rdf:Description></rdf:RDF></x:xmpmeta><?xpacket end="w"?>`);
}
/** El archivo nuevo ya está derecho: si los datos dijeran otra cosa, se giraría dos veces. */
export const xmpDerecho = (b) => (b.length ? new TextEncoder().encode(new TextDecoder().decode(b).replace(/(tiff:Orientation(?:="|>))[2-8]/g, '$11')) : b);
export const firmada = (m) => !!(m?.xmp?.length || m?.autor || m?.derechos);
function campos(m) {
  const f = m.fecha && m.fecha.replace(/-/g, ':').replace('T', ' ');
  const ifd0 = [[0x010f, 2, m.marca], [0x0110, 2, m.modelo], [0x0131, 2, 'Aurora Aleli'], [0x0132, 2, f], [0x013b, 2, m.autor], [0x8298, 2, m.derechos], [0x9c9d, 1, m.autor && utf16(m.autor)]];
  const exif = [[0x829a, 5, m.obturacion && fraccion(m.obturacion)], [0x829d, 5, m.apertura && [Math.round(m.apertura * 10), 10]], [0x8827, 3, m.iso && Math.round(m.iso)], [0x9003, 2, f], [0x920a, 5, m.focal && fraccion(m.focal)], [0xa420, 2, m.marcaPartida], [0xa434, 2, m.objetivo]];
  return [ifd0, exif].map((l) => l.filter((c) => c[2]));
}
/** Escribe directorios TIFF. `propios` son campos ya resueltos del archivo (para TIFF). Devuelve bytes desde la cabecera. */
export function directorios(m, propios = []) {
  const [a, b] = campos(m), t = new TextEncoder(), ifd0 = [...propios, ...a];
  if (b.length) ifd0.push([0x8769, 4, 0]);
  ifd0.sort((x, y) => x[0] - y[0]);
  const tam = (l) => 2 + l.length * 12 + 4, en1 = 8 + tam(ifd0); let datos = en1 + (b.length ? tam(b) : 0); const trozos = [], marcas = {};
  const extra = (u8) => { const o = datos; trozos.push([o, u8]); datos += u8.length + (u8.length % 2); return o; };
  const v = new DataView(new ArrayBuffer(65536)); v.setUint16(0, 0x4949, true); v.setUint16(2, 42, true); v.setUint32(4, 8, true);
  const escribe = (l, o) => {
    v.setUint16(o, l.length, true); o += 2;
    for (const [marca, tipo, x] of l) {
      v.setUint16(o, marca, true); v.setUint16(o + 2, tipo, true); let n = 1; const c = o + 8;
      if (tipo === 2) { const u = t.encode(`${x}\0`); n = u.length; if (n <= 4) u.forEach((q, i) => v.setUint8(c + i, q)); else v.setUint32(c, extra(u), true); }
      else if (tipo === 5) v.setUint32(c, extra(new Uint8Array(new Uint32Array(x).buffer)), true);
      else if (tipo === 1 || tipo === 7) { n = x.length; v.setUint32(c, extra(x), true); }
      else if (Array.isArray(x)) { n = x.length; v.setUint32(c, extra(new Uint8Array(new Uint16Array(x).buffer)), true); }
      else if (tipo === 3) v.setUint16(c, x, true); else v.setUint32(c, marca === 0x8769 ? en1 : x, true);
      v.setUint32(o + 4, n, true); marcas[marca] = c; o += 12;
    }
    v.setUint32(o, 0, true);
  };
  escribe(ifd0, 8); if (b.length) escribe(b, en1);
  const s = new Uint8Array(datos); s.set(new Uint8Array(v.buffer, 0, Math.min(datos, 65536))); for (const [o, u] of trozos) s.set(u, o);
  return { bytes: s, marcas };
}
/** Inserta EXIF en un JPG recién creado. */
export async function conExif(jpg, m) {
  const { bytes } = directorios(m), b = new Uint8Array(await jpg.slice(0, 2).arrayBuffer()), n = bytes.length + 8;
  if (b[0] !== 0xff || b[1] !== 0xd8) return jpg;
  const x = firmada(m) ? unir(new TextEncoder().encode('http://ns.adobe.com/xap/1.0/\0'), xmp(m)) : null, k = x && x.length + 2;
  return new Blob([b, new Uint8Array([0xff, 0xe1, n >> 8, n & 255, 0x45, 0x78, 0x69, 0x66, 0, 0]), bytes, ...(x ? [new Uint8Array([0xff, 0xe1, k >> 8, k & 255]), x] : []), jpg.slice(2)], { type: 'image/jpeg' });
}
const CRC = Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1; return n >>> 0; });
const bloquePng = (tipo, x) => { const t = new Uint8Array(x.length + 12), v = new DataView(t.buffer); v.setUint32(0, x.length); for (let i = 0; i < 4; i++) t[4 + i] = tipo.charCodeAt(i); t.set(x, 8); let c = 0xffffffff; for (let i = 4; i < t.length - 4; i++) c = CRC[(c ^ t[i]) & 255] ^ (c >>> 8); v.setUint32(t.length - 4, (c ^ 0xffffffff) >>> 0); return t; };
const unir = (...l) => { const s = new Uint8Array(l.reduce((n, x) => n + x.length, 0)); let o = 0; for (const x of l) { s.set(x, o); o += x.length; } return s; };
/** Perfil de color en un JPG, en los trozos de 64 kB que admite el formato. Sustituye al que ya hubiera. */
export async function conPerfilJpg(jpg, icc) {
  const MAX = 65519, n = Math.ceil(icc.length / MAX), l = Array.from({ length: n }, (_, i) => { const x = icc.subarray(i * MAX, (i + 1) * MAX), t = x.length + 16; return unir(new Uint8Array([0xff, 0xe2, t >> 8, t & 255, 0x49, 0x43, 0x43, 0x5f, 0x50, 0x52, 0x4f, 0x46, 0x49, 0x4c, 0x45, 0, i + 1, n]), x); });
  const resto = []; let o = 2; for (;;) { const c = new DataView(await jpg.slice(o, o + 18).arrayBuffer()); if (c.byteLength < 4 || c.getUint8(0) !== 0xff || c.getUint8(1) < 0xe0 || c.getUint8(1) > 0xef) break; const fin = o + 2 + c.getUint16(2); if (!(c.getUint8(1) === 0xe2 && c.byteLength >= 16 && c.getUint32(4) === 0x4943435f)) resto.push(jpg.slice(o, fin)); o = fin; }
  return new Blob([jpg.slice(0, 2), ...resto, ...l, jpg.slice(o)], { type: 'image/jpeg' });
}
/** Perfil de color en un PNG, en lugar de los datos de color que ya tuviera. */
export async function conPerfilPng(png, icc) {
  const z = new Uint8Array(await new Response(new Blob([icc]).stream().pipeThrough(new CompressionStream('deflate'))).arrayBuffer()), trozos = [png.slice(0, 33), bloquePng('iCCP', unir(new Uint8Array([0x49, 0x43, 0x43, 0, 0]), z))]; let o = 33;
  for (;;) { const c = new DataView(await png.slice(o, o + 8).arrayBuffer()); if (c.byteLength < 8) break; const t = String.fromCharCode(c.getUint8(4), c.getUint8(5), c.getUint8(6), c.getUint8(7)); if (t === 'IDAT') break; const fin = o + 12 + c.getUint32(0); if (!['iCCP', 'sRGB', 'gAMA', 'cHRM', 'cICP'].includes(t)) trozos.push(png.slice(o, fin)); o = fin; }
  return new Blob([...trozos, png.slice(o)], { type: 'image/png' });
}
/** WebP con perfil y datos de la toma: pasa al formato ampliado (VP8X) si no lo era. */
export async function conDatosWebp(webp, W, H, icc, m) {
  const b = new Uint8Array(await webp.arrayBuffer()), v = new DataView(b.buffer), id = (o) => String.fromCharCode(...b.subarray(o, o + 4)); if (id(0) !== 'RIFF' || id(8) !== 'WEBP') return webp;
  const trozo = (n, x) => { const c = new Uint8Array(8 + x.length + (x.length & 1)); for (let i = 0; i < 4; i++) c[i] = n.charCodeAt(i); new DataView(c.buffer).setUint32(4, x.length, true); c.set(x, 8); return c; }, imagen = []; let marcas = 0;
  for (let o = 12; o + 8 <= b.length;) { const n = id(o), t = v.getUint32(o + 4, true), fin = o + 8 + t + (t & 1); if (n === 'VP8X') marcas = b[o + 8] & 0x10; else if (!['ICCP', 'EXIF', 'XMP '].includes(n)) imagen.push(b.subarray(o, fin)); o = fin; }
  const exif = m && directorios(m).bytes, x = new Uint8Array(10); x[0] = marcas | (icc ? 0x20 : 0) | (exif ? 8 : 0) | (firmada(m) ? 4 : 0); for (const [i, t] of [[4, W - 1], [7, H - 1]]) { x[i] = t & 255; x[i + 1] = (t >> 8) & 255; x[i + 2] = t >> 16; }
  const cuerpo = [trozo('VP8X', x), ...(icc ? [trozo('ICCP', icc)] : []), ...imagen, ...(exif ? [trozo('EXIF', exif)] : []), ...(firmada(m) ? [trozo('XMP ', xmp(m))] : [])], cab = new Uint8Array(12); cab.set([0x52, 0x49, 0x46, 0x46]); cab.set([0x57, 0x45, 0x42, 0x50], 8); new DataView(cab.buffer).setUint32(4, 4 + cuerpo.reduce((n, c) => n + c.length, 0), true);
  return new Blob([cab, ...cuerpo], { type: 'image/webp' });
}
/** Inserta EXIF en un PNG, justo detrás de su cabecera. */
export async function conExifPng(png, m) {
  return new Blob([png.slice(0, 33), bloquePng('eXIf', directorios(m).bytes), ...(firmada(m) ? [bloquePng('iTXt', unir(new TextEncoder().encode('XML:com.adobe.xmp\0\0\0\0\0'), xmp(m)))] : []), png.slice(33)], { type: 'image/png' });
}
