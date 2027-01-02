// Una tarjeta en la esquina: informa o pregunta sin parar el trabajo.
import { el, icono } from './controles.js';

/** `botones`: [texto, acción, principal]. Pulsar uno cierra la tarjeta, salvo que `cerrar` sea false. */
export function tarjeta({ titulo, cuerpo = [], botones = [], cerrar = true }) {
  let pila = document.querySelector('.tarjetas'); if (!pila) { pila = el('div', { className: 'tarjetas' }); document.body.append(pila); }
  const quitar = () => caja.remove(), caja = el('section', { className: 'tarjeta-aviso' }, el('h2', { textContent: titulo }), ...cuerpo, el('div', { className: 'fila' }, ...botones.map(([t, f, si]) => el('button', { type: 'button', className: `boton ${si ? 'principal' : 'borde'}`, textContent: t, onclick: () => { if (cerrar) quitar(); f?.(); } }))));
  if (cerrar) { const x = el('button', { type: 'button', className: 'boton icono cierra', title: 'Cerrar', ariaLabel: 'Cerrar', onclick: quitar }); x.append(icono('M5 5l10 10M15 5 5 15')); caja.append(x); }
  caja.setAttribute('role', 'status'); pila.append(caja); return { caja, quitar };
}
