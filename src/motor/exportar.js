import { conDatosWebp, conExif, conExifPng, conPerfilJpg, conPerfilPng, directorios, xmp } from './exif.js';

/** Escala para que el lado largo no pase de `lado` (0 = tamaño completo). */
export const escalaDe = (m, lado) => (lado ? Math.min(1, lado / Math.max(m.W, m.H)) : 1);

/** Nitidez final según dónde se vaya a ver. La tinta se extiende en el papel: pide un radio mayor y más cantidad. */
export const DESTINOS = { pantalla: { nombre: 'Pantalla', radio: 0.6, cantidad: 0.9 }, papel: { nombre: 'Papel', radio: 1.1, cantidad: 1.3 } };
/** Radio y cantidad para el motor, o nada. `fuerza`: 1 suave, 2 media, 3 alta. */
export const nitidezFinal = ({ destino, fuerza = 2 } = {}) => { const d = DESTINOS[destino]; return d ? [d.radio, d.cantidad * ([0.5, 1, 1.6][fuerza - 1] ?? 1)] : undefined; };

/** Foto acabada en un lienzo de 8 bits. */
export async function aLienzo(motor, ajustes, { lado = 0, escala, capa, nitidez, perfil, avance = () => {} } = {}) {
  escala ??= escalaDe(motor.salida(ajustes), lado); let lienzo, ctx, hechos = 0;
  for await (const b of motor.exportar(ajustes, 8, { escala, capa, nitidez, perfil })) {
    if (!lienzo) { lienzo = new OffscreenCanvas(b.W, b.H); ctx = lienzo.getContext('2d', { alpha: false }); if (!ctx) throw new Error('No hay memoria suficiente para esta foto.'); }
    ctx.putImageData(new ImageData(b.datos, b.w, b.h), b.x, b.y);
    avance((hechos += b.w * b.h) / (b.W * b.H));
  }
  return lienzo;
}
/** Cabecera de un TIFF RGB de 16 bits sin comprimir, en una sola tira, con perfil y datos de la toma. */
export function cabeceraTiff(w, h, meta = {}, icc) {
  const propios = [[256, 4, w], [257, 4, h], [258, 3, [16, 16, 16]], [259, 3, 1], [262, 3, 2], [273, 4, 1], [277, 3, 3], [278, 4, h], [279, 4, w * h * 6], [282, 5, [300, 1]], [283, 5, [300, 1]], [284, 3, 1], [296, 3, 2]];
  if (icc) propios.push([34675, 7, icc]);
  if (meta?.autor || meta?.derechos) propios.push([700, 1, xmp(meta)]);
  const { bytes, marcas } = directorios(meta, propios);
  new DataView(bytes.buffer).setUint32(marcas[273], bytes.length, true);
  return bytes;
}
async function tiff(motor, ajustes, { lado, capa, nitidez, perfil, meta, icc, avance = () => {} }) {
  let pix, hechos = 0, W, H;
  for await (const b of motor.exportar(ajustes, 16, { escala: escalaDe(motor.salida(ajustes), lado), capa, nitidez, perfil })) {
    if (!pix) { ({ W, H } = b); pix = new Uint16Array(W * H * 3); }
    for (let y = 0; y < b.h; y++) {
      let o = ((b.y + y) * W + b.x) * 3, i = y * b.w * 4;
      for (let x = 0; x < b.w; x++, i += 4) for (let k = 0; k < 3; k++) pix[o++] = Math.min(1, Math.max(0, b.datos[i + k])) * 65535 + 0.5;
    }
    avance((hechos += b.w * b.h) / (W * H));
  }
  return new Blob([cabeceraTiff(W, H, meta, icc), pix], { type: 'image/tiff' });
}
const conMeta = (m) => m && Object.values(m).some(Boolean);
/** `hacer(motor, ajustes, { lado, calidad, capa, nitidez, perfil, meta, icc, avance })` devuelve el archivo. */
export const FORMATOS = {
  jpg: { nombre: 'JPG', detalle: 'Para compartir', async hacer(m, a, o) { let b = await (await aLienzo(m, a, o)).convertToBlob({ type: 'image/jpeg', quality: (o.calidad ?? 95) / 100 }); if (o.icc) b = await conPerfilJpg(b, o.icc); return conMeta(o.meta) ? conExif(b, o.meta) : b; } },
  png: { nombre: 'PNG', detalle: 'Sin pérdida', async hacer(m, a, o) { let b = await (await aLienzo(m, a, o)).convertToBlob({ type: 'image/png' }); if (o.icc) b = await conPerfilPng(b, o.icc); return conMeta(o.meta) ? conExifPng(b, o.meta) : b; } },
  webp: { nombre: 'WebP', detalle: 'Para la web: pesa menos que JPG', async hacer(m, a, o) { const l = await aLienzo(m, a, o); if (Math.max(l.width, l.height) > 16383) throw new Error('WebP no admite fotos de más de 16 383 píxeles de lado.'); const b = await l.convertToBlob({ type: 'image/webp', quality: (o.calidad ?? 95) / 100 }); return o.icc || conMeta(o.meta) ? conDatosWebp(b, l.width, l.height, o.icc, conMeta(o.meta) ? o.meta : null) : b; } },
  tif: { nombre: 'TIFF', detalle: '16 bits, para seguir editando', hacer: tiff },
};
