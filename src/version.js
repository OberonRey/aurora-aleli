// Aviso de versión nueva. Solo pregunta a GitHub si la persona lo pide o lo ha activado, como mucho una vez al día.
import * as nativo from './nativo.js';
import * as almacen from './almacen.js';
import { el } from './controles.js';
import { tarjeta } from './tarjeta.js';

const DIA = 864e5, abrir = (avisar) => nativo.version.pagina().catch((e) => avisar(String(e?.message ?? e)));
/** Las novedades de la publicación, sin los símbolos del formato. */
export const enClaro = (t) => t.replace(/\r/g, '').split('\n').map((l) => l.replace(/^#+\s*/, '').replace(/^\s*[-*]\s+/, '• ').replace(/\*\*|`/g, '').replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')).join('\n').replace(/\n{3,}/g, '\n\n').trim();
/** Si toca consultar: está activado y hace más de un día de la última vez. */
export const toca = (p, ahora = Date.now()) => p.buscarVersion === true && !(Math.abs(ahora - (p.versionMirada ?? 0)) < DIA);

/** Al arrancar: la primera vez pregunta si se quiere el aviso; después avisa si hay algo nuevo. */
export async function alArrancar(avisar) {
  if (!nativo.esPrograma) return; const p = await almacen.cargar('preferencias', {}), pon = (c) => { Object.assign(p, c); almacen.guardar('preferencias'); };
  if (p.buscarVersion === undefined) return void tarjeta({ titulo: '¿Te aviso cuando haya una versión nueva?', cuerpo: [el('p', { textContent: 'Una vez al día, la app consulta en GitHub cuál es la última. No envía nada de tus fotos ni de ti.' })], botones: [['Sí, avísame', () => { pon({ buscarVersion: true }); mirar(p, pon, avisar); }, true], ['No', () => pon({ buscarVersion: false })]] });
  if (toca(p)) await mirar(p, pon, avisar);
}
async function mirar(p, pon, avisar) {
  const v = await nativo.version.ultima().catch((e) => { console.warn(e); return null; }); if (!v) return; pon({ versionMirada: Date.now() }); if (!v.nueva || p.versionVista === v.ultima) return;
  tarjeta({ titulo: `Aurora Aleli ${v.ultima} ya está disponible`, cuerpo: [el('p', { textContent: `Tienes la ${v.actual}. Al actualizar se conservan tus fotos y tus ajustes.` })], botones: [['Ver y descargar', () => abrir(avisar), true], ['Ahora no', () => pon({ versionVista: v.ultima })]] });
}

/** Apartado de Preferencias. */
export async function panelVersion(caja, avisar) {
  if (!nativo.esPrograma) return caja.replaceChildren(el('p', { textContent: 'Las actualizaciones son para el programa de Windows.' }));
  const p = await almacen.cargar('preferencias', {}), q = el('input', { type: 'checkbox', checked: p.buscarVersion === true, onchange: () => { p.buscarVersion = q.checked; almacen.guardar('preferencias'); } }), r = el('div', { className: 'hueco' });
  const b = el('button', { type: 'button', className: 'boton principal', textContent: 'Buscar ahora', onclick: async () => {
    b.disabled = true; r.replaceChildren(el('p', { textContent: 'Consultando…' }));
    try {
      const v = await nativo.version.ultima(); p.versionMirada = Date.now(); almacen.guardar('preferencias');
      r.replaceChildren(el('p', { textContent: v.nueva ? `Hay una versión nueva: la ${v.ultima}. Tienes la ${v.actual}.` : `Tienes la última versión, la ${v.actual}.` }), ...(v.nueva ? [el('div', { className: 'fila' }, el('button', { type: 'button', className: 'boton borde', textContent: 'Abrir la página de descarga', onclick: () => abrir(avisar) })), el('pre', { className: 'novedades', textContent: enClaro(v.notas) })] : []));
    } catch (e) { r.replaceChildren(el('p', { textContent: String(e?.message ?? e) })); } finally { b.disabled = false; }
  } });
  caja.replaceChildren(el('p', { textContent: 'La app no se actualiza sola: te avisa y tú decides cuándo descargar la versión nueva. Al instalarla encima se conservan tu biblioteca y tus ajustes.' }), el('div', { className: 'fila' }, b), r, el('label', { className: 'casilla' }, q, 'Avisarme al abrir la app, como mucho una vez al día'), el('p', { className: 'nota', textContent: 'Se consulta la página de Aurora Aleli en GitHub. No se envía nada de tus fotos ni de ti.' }));
}
