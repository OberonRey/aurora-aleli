// Panel de capas: la foto abajo y, encima, tantas capas como haga falta. Los controles editan siempre la elegida.
import { deslizador, el, icono, opciones } from './controles.js';
import * as C from './motor/capas.js';
import { EFECTOS, LENTES } from './motor/motor.js';
import { porId } from './motor/peliculas.js';
import { esPrisma } from './motor/prisma.js';

const OJO = 'M2.5 10S5.200 5 10 5s7.500 5 7.500 5-2.700 5-7.500 5-7.500-5-7.500-5M10 7.800a2.200 2.200 0 1 0 0 4.400 2.200 2.200 0 0 0 0-4.400', CERRADO = 'M2.500 10S5.200 5 10 5s7.500 5 7.500 5-2.700 5-7.500 5-7.500-5-7.500-5M4 16 16 4';
const LUZ = ['exposicion', 'contraste', 'copia', 'blancos', 'negros', 'luces', 'sombras', 'vineta', 'claridad', 'textura', 'neblina', 'curvas', 'niveles'], COLOR = ['temperatura', 'tinte', 'saturacion', 'vibranza', 'ruedas', 'mezcla', 'primarios', 'lut', 'pielTono', 'pielSat', 'pielLuz', 'pielIgual'];
/** Qué lleva una capa, en pocas palabras. */
export function resumen(a) {
  const l = [], p = porId(a.pelicula), si = (k) => { const v = a[k]; return v != null && v !== 0 && v !== ''; };
  if (!p.neutra) l.push(p.nombre); if (p.neutra && a.granoSolo) l.push('Grano');
  if (a.optica) l.push(LENTES[a.optica]?.nombre ?? 'Lente'); if (a.vidrio) l.push(esPrisma(a) ? 'Prisma' : 'Vidrio'); if (a.arcoiris) l.push('Arcoíris'); if (a.chispas) l.push('Luces de cristal');
  if (a.reluz) l.push('Reiluminar'); if (a.resplandor) l.push('Brillo'); if (a.estrella) l.push('Estrella'); if (a.niebla) l.push('Niebla'); if (a.movimiento) l.push('Movimiento'); if (a.fuga) l.push('Fuga de luz'); if (a.efecto) l.push(EFECTOS[a.efecto]?.nombre ?? 'Cámara');
  if (LUZ.some(si)) l.push('Luz'); if (COLOR.some(si)) l.push('Color'); return l.join(', ');
}

/** `x` da acceso a la sala: ajustes(), aplicar(a), elegir(a), cambiar(a), soltar(), haySujeto(). */
export function panelCapas(x) {
  const lista = el('div', { className: 'lista-capas' }); lista.setAttribute('role', 'listbox'); lista.setAttribute('aria-label', 'Capas');
  const nueva = el('button', { type: 'button', className: 'opcion', title: 'Una capa nueva encima de la elegida, con sus propios ajustes', onclick: () => x.aplicar(C.anadir(x.ajustes())) }, 'Añadir capa');
  const i0 = () => C.elegida(x.ajustes()), bot = (t, d, f) => { const b = el('button', { type: 'button', className: 'accion', title: t, onclick: f }, icono(d)); b.setAttribute('aria-label', t); return b; };
  const copia = bot('Duplicar la capa', 'M7 7h9v9H7zM4 13V4h9', () => x.aplicar(C.duplicar(x.ajustes(), i0()))), sube = bot('Subir la capa', 'm5 12 5-5 5 5', () => x.aplicar(C.mover(x.ajustes(), i0(), i0() + 1))), baja = bot('Bajar la capa', 'm5 8 5 5 5-5', () => x.aplicar(C.mover(x.ajustes(), i0(), i0() - 1))), quita = bot('Eliminar la capa', 'M4.500 6h11M8 6V4h4v2M6 6l.7 10h6.600L14 6', () => x.aplicar(C.quitar(x.ajustes(), i0())));
  const op = deslizador({ id: 'capa-op', nombre: 'Opacidad', min: 0, max: 100, inicial: 100, texto: (v) => `${Math.round(v)} %` }, (v) => x.cambiar(C.retocar(x.ajustes(), i0(), { op: v })), x.soltar);
  const modo = el('select', { className: 'campo', onchange: () => x.aplicar(C.retocar(x.ajustes(), i0(), { modo: modo.value })) }, ...C.MODOS.map(([k, t]) => new Option(t, k))), zona = opciones('', C.ZONAS_CAPA.map(([k, t]) => [k, { todo: 'Todo', sujeto: 'Sujeto', fondo: 'Fondo' }[k] ?? t]), (v) => x.aplicar(C.retocar(x.ajustes(), i0(), { zona: v })));
  modo.id = 'capa-modo'; const nota = el('p', { className: 'nota' }), deUna = el('div', { className: 'hueco' }, op.caja, el('div', { className: 'control-elige' }, el('label', { htmlFor: 'capa-modo', textContent: 'Mezcla' }), modo), el('div', { className: 'control-elige' }, el('span', { textContent: 'En' }), zona.caja));
  const barra = el('div', { className: 'mandos-capa' }, nueva, el('span'), copia, sube, baja, quita), cuerpo = el('div', { className: 'cuerpo' }, lista, barra, deUna, nota), cuantas = el('small');
  const abre = el('button', { type: 'button', className: 'pliega', onclick: () => { plegar(!cuerpo.hidden); x.alPlegar?.(!cuerpo.hidden); } }, icono('m8 5 5 5-5 5'), el('span', { textContent: 'Capas' }), cuantas), caja = el('section', { className: 'seccion capas' }, el('h3', {}, abre), cuerpo);
  const plegar = (si) => { cuerpo.hidden = si; abre.setAttribute('aria-expanded', !si); cuantas.hidden = !si; }; plegar(false);
  let arrastra = -1, escribe = false;
  const renombra = (i, b) => {
    const c = C.listar(x.ajustes())[i], n = el('input', { className: 'campo', value: c.nombre, maxLength: 30 }); let fuera = false; escribe = true; n.setAttribute('aria-label', 'Nombre de la capa');
    const fin = (si) => { if (fuera) return; fuera = true; escribe = false; const t = n.value.trim(); if (si && t && t !== c.nombre) x.aplicar(C.retocar(x.ajustes(), i, { nombre: t })); else poner(x.ajustes()); };
    n.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Enter') fin(true); if (e.key === 'Escape') fin(false); }); n.addEventListener('blur', () => fin(true)); b.replaceWith(n); n.focus(); n.select();
  };
  function poner(a) {
    if (escribe) return; const l = C.listar(a), k = C.elegida(a), con = lista.contains(document.activeElement);
    lista.replaceChildren(...l.map((c, i) => {
      const ver = el('button', { type: 'button', className: 'accion', title: c.oculta ? 'Mostrar la capa' : 'Ocultar la capa', onclick: () => x.aplicar(C.retocar(x.ajustes(), i, { oculta: !c.oculta })) }, icono(c.oculta ? CERRADO : OJO)); ver.setAttribute('aria-label', `${ver.title}: ${c.nombre}`); ver.setAttribute('aria-pressed', !c.oculta); if (!i) ver.style.visibility = 'hidden';
      const b = el('button', { type: 'button', className: 'nombre-capa', title: i ? 'Doble clic para cambiar el nombre. Arrástrala para cambiarla de sitio' : 'La foto revelada. Las capas van encima', onclick: () => x.elegir(C.elegir(x.ajustes(), i)) }, el('b', { textContent: c.nombre }), el('span', { textContent: resumen(c.a) || (i ? 'Vacía' : 'Sin cambios') }));
      b.setAttribute('role', 'option'); b.setAttribute('aria-selected', i === k); b.tabIndex = i === k ? 0 : -1; if (i) b.ondblclick = () => renombra(i, b);
      const f = el('div', { className: `fila-capa${i === k ? ' elegida' : ''}${c.oculta ? ' oculta' : ''}` }, ver, b, el('small', { textContent: i && c.op < 100 ? `${Math.round(c.op)} %` : '' }));
      if (i) { f.draggable = true; f.addEventListener('dragstart', (e) => { arrastra = i; e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', c.nombre); }); }
      f.addEventListener('dragover', (e) => { if (arrastra > 0 && i) { e.preventDefault(); f.classList.add('encima'); } }); f.addEventListener('dragleave', () => f.classList.remove('encima'));
      f.addEventListener('drop', (e) => { e.preventDefault(); e.stopPropagation(); const j = arrastra; arrastra = -1; if (j > 0 && i) x.aplicar(C.mover(x.ajustes(), j, i)); }); f.addEventListener('dragend', () => { arrastra = -1; });
      return f;
    }).reverse());
    if (con) lista.querySelector('[aria-selected="true"]')?.focus();
    const c = l[k]; nueva.disabled = copia.disabled = l.length >= C.MAX_CAPAS; deUna.hidden = !k; for (const [b, no] of [[copia, l.length < 2 && !resumen(c.a)], [sube, !k || k === l.length - 1], [baja, k < 2], [quita, !k]]) b.hidden = no;
    cuantas.textContent = l.length < 2 ? '' : c.nombre; op.poner(c.op); modo.value = c.modo; zona.poner(c.zona);
    nota.textContent = l.length < 2 ? 'Cada capa lleva su película, su grano, su luz, su color y sus efectos.' : k && c.zona !== 'todo' && !x.haySujeto() ? x.buscando() ? 'Buscando al sujeto… La primera vez tarda unos segundos.' : 'Aún no hay un sujeto separado. Si no aparece solo, márcalo en Efectos › Luz › Sujeto que brilla.' : k && !resumen(c.a) ? `Lo que cambies ahora en Película, Luz, Color y Efectos se aplica solo a «${c.nombre}».` : ''; nota.hidden = !nota.textContent;
  }
  lista.addEventListener('keydown', (e) => { const d = { ArrowUp: 1, ArrowDown: -1 }[e.key]; if (!d || e.target.tagName === 'INPUT') return; e.preventDefault(); const a = x.ajustes(), k = C.elegida(a); if (e.altKey) x.aplicar(C.mover(a, k, k + d)); else x.elegir(C.elegir(a, k + d)); });
  return { caja, poner, plegar };
}
