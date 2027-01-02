// Lista de pasos de la foto abierta: un clic lleva a cualquier punto de la edición.
import { el } from './controles.js';
import { nombrarPaso } from './pasos.js';

/**
 * `boton` abre la lista dentro de `caja`. `leer()` da { historia, punto, etiquetas }; `ir(i)` salta a un paso.
 * Mientras está cerrada no hace nada.
 */
export function crearHistorial(boton, caja, { leer, ir }) {
  const lista = el('div', { className: 'pasos' }), vacio = el('p', { className: 'nota', textContent: 'Aún no has cambiado nada.' }), nota = el('p', { className: 'nota', textContent: 'La lista dura hasta que cierres el programa. Tu edición se guarda siempre.' }), nombres = new WeakMap(); let hecha = null;
  lista.setAttribute('role', 'listbox'); lista.setAttribute('aria-label', 'Pasos de la edición'); caja.append(el('h2', { textContent: 'Historial' }), vacio, lista, nota);
  const nombre = (h, i, etiquetas) => { const p = h[i]; if (!i) return { texto: 'Inicio', valor: '', capa: '' }; if (!nombres.has(p)) nombres.set(p, etiquetas.has(p) ? { texto: etiquetas.get(p), valor: '', capa: '' } : nombrarPaso(h[i - 1], p)); return nombres.get(p); };
  function pintar() {
    if (caja.hidden) return; const { historia: h, punto, etiquetas } = leer(); vacio.hidden = h.length > 1; lista.hidden = nota.hidden = h.length < 2;
    if (hecha !== h) {      // lo último arriba, como se busca
      hecha = h; lista.replaceChildren(...h.map((_, i) => { const n = nombre(h, i, etiquetas), b = el('button', { type: 'button', className: 'paso', onclick: () => ir(i) }, el('span', {}, n.texto, n.capa ? el('small', { textContent: n.capa }) : null), el('b', { textContent: n.valor })); b.setAttribute('role', 'option'); return b; }).reverse());
    }
    [...lista.children].forEach((b, j) => { const i = h.length - 1 - j; b.setAttribute('aria-selected', i === punto); b.classList.toggle('despues', i > punto); b.tabIndex = i === punto ? 0 : -1; if (i === punto) b.scrollIntoView({ block: 'nearest' }); });
  }
  const abrir = (si) => { caja.hidden = !si; boton.setAttribute('aria-expanded', si); if (si) { hecha = null; pintar(); lista.querySelector('[aria-selected="true"]')?.focus(); } };
  boton.onclick = () => abrir(caja.hidden);
  lista.addEventListener('keydown', (e) => { const d = { ArrowUp: 1, ArrowDown: -1 }[e.key]; if (!d) return; e.preventDefault(); e.stopPropagation(); const { historia: h, punto } = leer(), i = punto + d; if (h[i]) { ir(i); lista.querySelector('[aria-selected="true"]')?.focus(); } });
  caja.addEventListener('keydown', (e) => { if (e.key === 'Escape') { e.stopPropagation(); abrir(false); boton.focus(); } });
  return { pintar, abrir, abierta: () => !caja.hidden };
}
