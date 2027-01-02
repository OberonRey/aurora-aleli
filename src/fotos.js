// Fotos acabadas para componer: la versión revelada, su silueta y, al exportar, una copia más grande.
import * as nativo from './nativo.js';
import * as ia from './ia.js';
import { enMarcha, eventos as modelosIa } from './modelos.js';
import { enFondo } from './mapas.js';
import { cerrarTaller, conFoto } from './taller.js';
import { completar, receta } from './almacen.js';
import { ES_RAW } from './entrada.js';
import { aLienzo } from './motor/exportar.js';

const guardadas = new Map(), siluetas = new Map(); let version = Date.now();
/** Olvida lo cargado: las fotos pueden haberse revelado de otra forma. */
export function renovar() { version = Date.now(); guardadas.clear(); siluetas.clear(); }
/** Un RAW sin tocar se enseña revelado por la app, no con la vista previa de la cámara: así la composición y el archivo final tienen el mismo color. */
const crudas = new Map();
async function cruda(id) {
  if (id.startsWith('r:') || !nativo.esPrograma || await receta(id)) return null; if (crudas.has(id)) return crudas.get(id);
  const f = await nativo.deBiblioteca(id).catch(() => null); if (!f || !ES_RAW.test(f.name)) return null;
  const p = conFoto(id, (m, a, { capa }) => aLienzo(m, a, { lado: 1600, capa }), { rapido: true }).then(createImageBitmap); crudas.set(id, p); p.catch(() => crudas.delete(id)); cerrarTaller(); if (crudas.size > 60) crudas.delete(crudas.keys().next().value); return p;
}
export function imagen(id) {
  if (!guardadas.has(id)) {
    const p = (async () => { const c = await cruda(id).catch(() => null); if (c) return c; const r = await fetch(nativo.urlFoto(id, { lado: 1600, v: version })); if (!r.ok) throw new Error('No se encuentra una de las fotos.'); return createImageBitmap(await r.blob()); })();
    guardadas.set(id, p); p.then((b) => { p.lista = b; }, () => guardadas.delete(id)); if (guardadas.size > 120) guardadas.delete(guardadas.keys().next().value);
  }
  return guardadas.get(id);
}
/** La imagen si ya está cargada; si no, la pide y avisa con `luego`. */
export function yaCargada(id, luego) { const p = imagen(id); if (p.lista) return p.lista; p.then(luego, () => {}); return null; }
/** Opacidad del sujeto en un lienzo del tamaño de la foto, o null si no se puede separar. */
export function silueta(id) {
  if (!siluetas.has(id)) {
    const p = (async () => {
      if (!(await ia.estado()).sujeto) { sinModelo = true; return null; } const im = await imagen(id), k = Math.min(1, 1200 / Math.max(im.width, im.height)), w = Math.round(im.width * k), h = Math.round(im.height * k), c = new OffscreenCanvas(w, h), g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(im, 0, 0, w, h);
      const px = g.getImageData(0, 0, w, h), { m } = await enFondo({ w, h, rgba: px.data, sujeto: await ia.sujeto(im) }), o = new ImageData(w, h); for (let i = 0; i < m.length; i++) o.data[i * 4 + 3] = m[i] * 255; g.clearRect(0, 0, w, h); g.putImageData(o, 0, 0); return c;
    })(); siluetas.set(id, p); p.then((b) => { p.lista = b; }, () => siluetas.delete(id)); if (siluetas.size > 110) siluetas.delete(siluetas.keys().next().value);
  }
  return siluetas.get(id);
}
let sinModelo = false; modelosIa.addEventListener('cambio', () => { if (!sinModelo || enMarcha()) return; sinModelo = false; siluetas.clear(); });
export function yaSilueta(id, luego) { const p = silueta(id); if ('lista' in p) return p.lista; p.then(luego, () => {}); return null; }
const DE_FORMA = ['giro', 'voltear', 'angulo', 'perspV', 'perspH', 'aspecto', 'recorte', 'proporcion', 'lente', 'distorsion', 'aberracion', 'vinLente'];
/** La foto antes de revelarla: el mismo recorte y la misma lente, sin película, luz ni color. Null si está sin revelar. */
export async function sinRevelar(id, lado = 1600) { const r = await receta(id); if (!r) return null; return conFoto(id, (m, a) => aLienzo(m, a, { lado }), { rapido: true, ajustes: completar({ pelicula: 'neutra', grano: 0, halo: 0, ...Object.fromEntries(DE_FORMA.map((k) => [k, r[k]])) }) }); }
/** Copia revelada con el lado largo de `lado` píxeles, para exportar. */
export async function grande(id, lado, { rapido = false } = {}) { const im = await imagen(id); if (id.startsWith('r:') || lado <= Math.max(im.width, im.height) * 1.04) return im; return conFoto(id, (m, a, { capa }) => aLienzo(m, a, { lado, capa }), { final: !rapido, rapido }); }
