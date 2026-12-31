// Modelos de IA del programa. Se ejecutan en este PC; sin ellos, la app usa métodos aproximados.
import * as nativo from './nativo.js';

let hay; const relojes = {};
/** Qué modelos están instalados: { distancia, sujeto, ruido }. */
export const estado = async () => (hay ??= nativo.esPrograma ? await nativo.iaEstado().catch(() => ({})) : {});
// Los modelos ocupan mucha memoria gráfica: se sueltan al rato de no usarse.
const usar = async (cual, f) => { clearTimeout(relojes[cual]); try { return await f(); } finally { relojes[cual] = setTimeout(() => nativo.iaSoltar(cual), cual === 'ruido' ? 3000 : 25000); } };

/** Cercanía de cada punto (0 lejos, 1 cerca) de un lienzo o mapa de bits. */
export const distancia = (img) => usar('distancia', async () => {
  // El lado largo es siempre el mismo: así el modelo no se prepara de nuevo con cada foto.
  const k = 1022 / Math.max(img.width, img.height), w = Math.max(14, Math.round((img.width * k) / 14) * 14), h = Math.max(14, Math.round((img.height * k) / 14) * 14);
  const r = await nativo.iaMirar('distancia', pixeles(img, w, h), w, h), u = new Uint16Array(r), d = new Float32Array(u.length);
  for (let i = 0; i < d.length; i++) d[i] = u[i] / 65535;
  return { w, h, d };
});
/** Cuánto es sujeto cada punto, de 0 a 1. */
export const sujeto = (img) => usar('sujeto', async () => {
  const w = 1024, u = new Uint8Array(await nativo.iaMirar('sujeto', pixeles(img, w, w), w, w)), d = new Float32Array(u.length);
  for (let i = 0; i < d.length; i++) d[i] = u[i] / 255;
  return { w, h: w, d };
});
export const ruido = (rgb, lado) => usar('ruido', async () => new Uint16Array(await nativo.iaMirar('ruido', new Uint8Array(rgb.buffer), lado, lado)));

function pixeles(img, w, h) {
  const c = new OffscreenCanvas(w, h).getContext('2d', { willReadFrequently: true }); c.imageSmoothingQuality = 'high'; c.drawImage(img, 0, 0, w, h);
  return new Uint8Array(c.getImageData(0, 0, w, h).data.buffer);
}
