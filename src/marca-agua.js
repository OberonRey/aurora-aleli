// Marca de agua: un texto o un logo sobre la foto exportada. Nunca toca el revelado.
export const SITIOS = [['ai', 'Arriba a la izquierda'], ['ac', 'Arriba'], ['ad', 'Arriba a la derecha'], ['ci', 'Izquierda'], ['cc', 'Centro'], ['cd', 'Derecha'], ['bi', 'Abajo a la izquierda'], ['bc', 'Abajo'], ['bd', 'Abajo a la derecha']];
export const MARCA = { tipo: '', texto: '', logo: '', sitio: 'bd', tam: 20, alfa: 80, tono: 'claro' };
/** Caja de la marca en una foto de W × H. `r` es su proporción y `tam`, el tanto por ciento del ancho. */
export function encajarMarca(W, H, r, { tam, sitio }) {
  let w = (W * tam) / 100, h = w / r; const tope = H * 0.5; if (h > tope) { h = tope; w = h * r; }
  const m = sitio === 'cc' ? 0 : Math.min(W, H) * 0.035, X = { i: m, c: (W - w) / 2, d: W - w - m }, Y = { a: m, c: (H - h) / 2, b: H - h - m };
  return { x: X[sitio[1]], y: Y[sitio[0]], w, h };
}
const LETRA = '600 100px "Segoe UI Variable Display", "Segoe UI", sans-serif'; let logo = { de: '', im: null };
/** Abre el logo antes de exportar. Devuelve la marca lista para pintar, o null si no hay. */
export async function prepararMarca(m) {
  if (!m?.tipo) return null;
  if (m.tipo === 'texto') { const t = m.texto.trim(); if (!t) return null; const c = new OffscreenCanvas(1, 1).getContext('2d'); c.font = LETRA; return { ...m, texto: t, r: Math.max(0.2, c.measureText(t).width / 120) }; }
  if (!m.logo) return null; if (logo.de !== m.logo) logo = { de: m.logo, im: await createImageBitmap(await (await fetch(m.logo)).blob()) };
  return { ...m, im: logo.im, r: logo.im.width / logo.im.height };
}
/** Pinta la marca en una foto de W × H píxeles; `c` puede estar desplazado a un bloque. */
export function pintarMarca(c, q, W, H) {
  const { x, y, w, h } = encajarMarca(W, H, q.r, q); c.save(); c.globalAlpha = q.alfa / 100; c.imageSmoothingQuality = 'high';
  if (q.im) c.drawImage(q.im, x, y, w, h);
  else { const k = h / 120, claro = q.tono === 'claro'; c.translate(x, y); c.scale(k, k); c.font = LETRA; c.textBaseline = 'alphabetic'; c.shadowColor = claro ? '#0008' : '#fff8'; c.shadowBlur = 9 * k; c.fillStyle = claro ? '#fff' : '#111'; c.fillText(q.texto, 0, 92); }
  c.restore();
}
/** Añade la marca a la capa que el motor pide en cada bloque. `s` es la medida final de la foto, {W, H}. */
export const conMarca = (capa, q, s) => (!q ? capa : (x, y, w, h, escala) => { const l = capa?.(x, y, w, h, escala) ?? new OffscreenCanvas(w, h), c = l.getContext('2d'); c.setTransform(1, 0, 0, 1, -x, -y); pintarMarca(c, q, Math.round(s.W * escala), Math.round(s.H * escala)); return l; });
