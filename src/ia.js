// Modelos de IA del programa. Se ejecutan en este PC; sin ellos, la app usa métodos aproximados.
import * as nativo from './nativo.js';

let hay; const relojes = {};
/** Qué modelos están instalados: { distancia, sujeto, forma, ruido, raw, objeto, subtitulos }. */
export const estado = async () => (hay ??= nativo.esPrograma ? await nativo.iaEstado().catch(() => ({})) : {});
/** Vuelve a mirar qué hay, después de descargar o quitar un modelo. */
export const refrescar = () => { hay = undefined; return estado(); };
// Los modelos ocupan mucha memoria gráfica: se sueltan al rato de no usarse.
const abiertos = new Set(), TARDA = { ruido: 3000, raw: 5000, sujeto: 4000, distancia: 4000, forma: 2000 };      // el de sujeto reserva más de 5 GB y su resultado ya queda guardado
/** La limpieza necesita la tarjeta gráfica entera: con otros modelos en la memoria va seis veces más lenta. */
const despejar = (menos) => Promise.all([...abiertos].filter((k) => k !== menos).map((k) => { clearTimeout(relojes[k]); abiertos.delete(k); return nativo.iaSoltar(k); }));
const usar = async (cual, f) => { abiertos.add(cual); clearTimeout(relojes[cual]); try { return await f(); } finally { relojes[cual] = setTimeout(() => { abiertos.delete(cual); nativo.iaSoltar(cual); }, TARDA[cual] ?? 20000); } };

/** Cercanía de cada punto (0 lejos, 1 cerca) de un lienzo o mapa de bits. */
export const distancia = (img) => usar('distancia', async () => {
  // El lado largo es siempre el mismo: así el modelo no se prepara de nuevo con cada foto.
  const k = 1022 / Math.max(img.width, img.height), w = Math.max(14, Math.round((img.width * k) / 14) * 14), h = Math.max(14, Math.round((img.height * k) / 14) * 14);
  const r = await nativo.iaMirar('distancia', pixeles(img, w, h), w, h), u = new Uint16Array(r), d = new Float32Array(u.length);
  for (let i = 0; i < d.length; i++) d[i] = u[i] / 65535;
  return { w, h, d };
});
/** Hacia dónde mira cada punto: tres bytes por punto. */
export const forma = (img) => usar('forma', async () => {
  const k = 1064 / Math.max(img.width, img.height), w = Math.max(28, Math.round((img.width * k) / 28) * 28), h = Math.max(28, Math.round((img.height * k) / 28) * 28);
  return { w, h, d: new Uint8Array(await nativo.iaMirar('forma', pixeles(img, w, h), w, h)) };
});
/** Cuánto es sujeto cada punto, de 0 a 1. */
export const sujeto = (img) => usar('sujeto', async () => {
  const w = 1024, u = new Uint8Array(await nativo.iaMirar('sujeto', pixeles(img, w, w), w, w)), d = new Float32Array(u.length);
  for (let i = 0; i < d.length; i++) d[i] = u[i] / 255;
  return { w, h: w, d };
});
export const ruido = (rgb, lado) => usar('ruido', async () => new Uint16Array(await nativo.iaMirar('ruido', new Uint8Array(rgb.buffer), lado, lado)));

/** Pasa a texto hasta 30 s de sonido a 16 kHz: { frases: [{ de, a, t }], hasta, idioma }. */
export const escuchar = (muestras, idioma = '') => usar('subtitulos', () => nativo.iaEscuchar(muestras, idioma));

let mirada = null, turno = Promise.resolve();      // la foto que el modelo de objetos tiene en la memoria
/** El objeto que hay en el punto (x, y), de 0 a 1, de un lienzo. `foto` identifica la foto: con la misma, los clics siguientes son inmediatos. */
export const objeto = (img, foto, x, y, talla = 0) => {
  const r = turno.then(() => usar('objeto', async () => {
    const w = 1024; if (mirada !== foto) { mirada = null; await nativo.iaMirar('escena', pixeles(img, w, w), w, w); mirada = foto; }
    const u = new Uint8Array(await nativo.iaObjeto(x, y, talla)), d = new Float32Array(u.length); for (let i = 0; i < d.length; i++) d[i] = u[i] / 255;
    const lado = Math.sqrt(d.length); return { w: lado, h: lado, d };
  }));
  turno = r.catch(() => {}); return r;
};

const otros = new WeakSet();      // fotos cuyo sensor no admite la limpieza de RAW
/** Si esta foto se puede limpiar desde el RAW, que es más rápido y conserva más detalle. */
export const desdeRaw = (foto, e) => !!(foto?.lineal && e?.raw && !otros.has(foto));
/** Limpia el ruido de la foto cargada en `motor` por el mejor camino. Devuelve si terminó. */
export async function limpiar(motor, archivo, { medio = false, sigue = () => true, avance = () => {} } = {}) {
  const e = await estado(), foto = motor.foto;
  if (desdeRaw(foto, e)) {
    try {
      await despejar('raw');
      const f = await usar('raw', () => nativo.limpiarRaw(archivo, (v) => { avance(v); return sigue() && motor.foto === foto; }));
      try { if (!sigue() || motor.foto !== foto) return false; motor.ponerLimpia(f); return true; } finally { f.close(); }
    } catch (x) { const t = String(x?.message ?? x); if (t === 'cancelado') return false; if (t !== 'sensor') throw x; otros.add(foto); }
  }
  if (e.ruido) await despejar('ruido');
  return e.ruido ? motor.limpiar(ruido, { medio, sigue, avance }) : false;
}

function pixeles(img, w, h) {
  const c = new OffscreenCanvas(w, h).getContext('2d', { willReadFrequently: true }); c.imageSmoothingQuality = 'high'; c.drawImage(img, 0, 0, w, h);
  return new Uint8Array(c.getImageData(0, 0, w, h).data.buffer);
}
