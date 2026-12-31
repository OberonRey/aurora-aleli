// Datos de la toma dentro del archivo exportado. Nunca incluye la ubicación.
const fraccion = (v) => { if (v > 0 && v < 0.4) return [1, Math.round(1 / v)]; const d = Number.isInteger(v) ? 1 : 100; return [Math.round(v * d), d]; };
function campos(m) {
  const f = m.fecha && m.fecha.replace(/-/g, ':').replace('T', ' ');
  const ifd0 = [[0x010f, 2, m.marca], [0x0110, 2, m.modelo], [0x0131, 2, 'Aurora Aleli'], [0x0132, 2, f]];
  const exif = [[0x829a, 5, m.obturacion && fraccion(m.obturacion)], [0x829d, 5, m.apertura && [Math.round(m.apertura * 10), 10]], [0x8827, 3, m.iso && Math.round(m.iso)], [0x9003, 2, f], [0x920a, 5, m.focal && fraccion(m.focal)], [0xa434, 2, m.objetivo]];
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
      else if (tipo === 7) { n = x.length; v.setUint32(c, extra(x), true); }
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
  return new Blob([b, new Uint8Array([0xff, 0xe1, n >> 8, n & 255, 0x45, 0x78, 0x69, 0x66, 0, 0]), bytes, jpg.slice(2)], { type: 'image/jpeg' });
}
const CRC = Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1; return n >>> 0; });
/** Inserta EXIF en un PNG, justo detrás de su cabecera. */
export async function conExifPng(png, m) {
  const { bytes } = directorios(m), t = new Uint8Array(bytes.length + 12), v = new DataView(t.buffer); v.setUint32(0, bytes.length); t.set([0x65, 0x58, 0x49, 0x66], 4); t.set(bytes, 8);
  let c = 0xffffffff; for (let i = 4; i < t.length - 4; i++) c = CRC[(c ^ t[i]) & 255] ^ (c >>> 8); v.setUint32(t.length - 4, (c ^ 0xffffffff) >>> 0);
  return new Blob([png.slice(0, 33), t, png.slice(33)], { type: 'image/png' });
}
