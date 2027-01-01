// Estrellas y marcas de elegida o rechazada. Las comparten Biblioteca, Revelar y la comparación.
import * as almacen from './almacen.js';
import { el, icono } from './controles.js';

export const cambios = new EventTarget();
let E = {}, M = {};
export async function cargarMarcas() { E = await almacen.cargar('estrellas', {}); M = await almacen.cargar('marcas', {}); }
export const estrellasDe = (id) => E[id] ?? 0;
/** 1 elegida, -1 rechazada, 0 sin marcar. */
export const marcaDe = (id) => M[id] ?? 0;
const pon = (que, datos, ids, v) => { for (const id of ids) { if (v) datos[id] = v; else delete datos[id]; } almacen.guardar(que); cambios.dispatchEvent(new CustomEvent('cambio', { detail: { que, ids } })); };
export const puntuar = (ids, v) => pon('estrellas', E, ids, v);
export const marcar = (ids, v) => pon('marcas', M, ids, v);

export const SI = 'M5 17.500V3.500M5 4.500h10l-2.500 3.500 2.500 3.500H5', NO = 'M5 5l10 10M15 5 5 15';
export { teclaMarca } from './recorrer.js';
/** Botones de elegir, rechazar y estrellas. `alMarcar(id, marca)` avisa cuando se pulsa una marca. */
export function crearMarcador({ alMarcar = () => {} } = {}) {
  let id = null;
  const b = (v, d, t) => { const q = el('button', { type: 'button', className: v > 0 ? 'bandera si' : 'bandera no', title: t, onclick: (e) => { e.stopPropagation(); const n = marcaDe(id) === v ? 0 : v; marcar([id], n); alMarcar(id, n); } }, icono(d)); q.setAttribute('aria-label', t); return q; };
  const si = b(1, SI, 'Elegir (P)'), no = b(-1, NO, 'Rechazar (X)');
  const est = el('div', { className: 'estrellas' }, ...[1, 2, 3, 4, 5].map((k) => el('button', { type: 'button', textContent: '★', title: `${k} ${k === 1 ? 'estrella' : 'estrellas'}`, onclick: (e) => { e.stopPropagation(); puntuar([id], estrellasDe(id) === k ? 0 : k); } })));
  const caja = el('div', { className: 'marcador' }, si, no, est);
  const pinta = () => { if (!id) return; const m = marcaDe(id), e = estrellasDe(id); si.setAttribute('aria-pressed', m > 0); no.setAttribute('aria-pressed', m < 0); [...est.children].forEach((q, i) => q.classList.toggle('on', i < e)); };
  cambios.addEventListener('cambio', (e) => { if (e.detail.ids.includes(id)) pinta(); });
  return { caja, poner(x) { id = x; caja.hidden = !x; pinta(); } };
}
