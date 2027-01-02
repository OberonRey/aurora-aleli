// Los modelos de IA que aún no están: pregunta antes de descargarlos, enseña el avance y avisa cuando ya se pueden usar.
import * as nativo from './nativo.js';
import * as ia from './ia.js';
import { avisar } from './avisos.js';
import { el } from './controles.js';
import { tarjeta } from './tarjeta.js';

export const MODELOS = {
  sujeto: ['Separar a la persona', 'Capas y efectos en el sujeto o el fondo, sujeto que brilla y textos detrás de la persona.'],
  objeto: ['Elegir objetos con un clic', 'Añadir o quitar del sujeto lo que señales.'],
  distancia: ['Medir distancias', 'Desenfoque de las lentes, luz que puedes colocar y cielo por zonas.'],
  forma: ['Ver el volumen', 'Reiluminar siguiendo la forma de las caras, la ropa y los objetos.'],
  raw: ['Limpiar el ruido del RAW', 'La limpieza de más calidad, en archivos RAW.'],
  ruido: ['Limpiar el ruido de JPG y TIFF', 'Para fotos que no vienen de un RAW.'],
  subtitulos: ['Subtítulos automáticos', 'Pasa a texto la voz de tus vídeos.'],
};
export const peso = (b) => (b >= 1e9 ? `${(b / 1e9).toFixed(1).replace('.', ',')} GB` : b >= 1e6 ? `${Math.round(b / 1e6)} MB` : `${Math.max(1, Math.round(b / 1e3))} kB`);
export const eventos = new EventTarget();
let preguntando = false, bajando = null;      // { cuales, v, de }
const dichos = new Set();      // lo que ya se ha rechazado desde que se abrió la app
export const enMarcha = () => bajando;
const avisa = () => eventos.dispatchEvent(new Event('cambio'));
if (nativo.esPrograma) nativo.alDescargar((p) => { if (bajando) { Object.assign(bajando, p); avisa(); } });

/** Lo que hay que bajar para tener `cuales`, en bytes. El motor común se cuenta una vez. */
function cuanto(l, cuales) { const f = cuales.filter((k) => !l.modelos[k].listo); return f.reduce((s, k) => s + l.modelos[k].baja, 0) - (l.motor ? 0 : Math.max(0, f.length - 1) * l.pesaMotor); }

/** Descarga sin preguntar: quien llama ya tiene el sí. Devuelve si han quedado listos. */
export async function bajar(cuales) {
  if (bajando) { avisar('Ya hay una descarga en marcha. Espera a que termine.'); return false; }
  const nombre = cuales.length > 1 ? 'los modelos de IA' : `«${MODELOS[cuales[0]][0]}»`; bajando = { cuales, v: 0, de: 0 };
  const barra = el('progress', { max: 1, value: 0 }), texto = el('p', { className: 'nota', textContent: 'Conectando…' }), t = tarjeta({ titulo: `Descargando ${nombre}`, cuerpo: [barra, texto], botones: [['Cancelar', () => nativo.modelos.cancelar()]], cerrar: false });
  const ve = () => { if (!bajando?.de) return; barra.value = bajando.v / bajando.de; barra.setAttribute('aria-label', 'Descarga'); texto.textContent = bajando.v === bajando.de ? 'Comprobando…' : `${peso(bajando.v)} de ${peso(bajando.de)}. Puedes seguir trabajando.`; }; eventos.addEventListener('cambio', ve); avisa();
  try {
    const si = await nativo.modelos.bajar(cuales); avisar(si ? `Listo: ya puedes usar ${nombre}.` : 'Descarga cancelada. Si la repites, sigue desde donde se quedó.'); return si;
  } catch (e) { avisar(`No se pudo descargar ${nombre}. ${e?.message ?? e}`); return false; }
  finally { bajando = null; t.quitar(); eventos.removeEventListener('cambio', ve); await ia.refrescar(); avisa(); }
}
/**
 * Asegura que están los modelos `cuales`. Si falta alguno, pregunta y lo descarga. Devuelve si se pueden usar.
 * `para` completa «Para … hace falta». Con `insiste` en false, no repite la pregunta tras un no.
 */
export async function pedir(cuales, para, { insiste = true } = {}) {
  if (!nativo.esPrograma) { if (insiste) avisar('Esta función necesita el programa de Windows.'); return false; }
  const e = await ia.estado(), faltan = cuales.filter((k) => !e[k]); if (!faltan.length) return true;
  if (bajando) { if (insiste) avisar('Espera a que termine la descarga en marcha.'); return false; }
  if (!insiste && faltan.every((k) => dichos.has(k))) return false; if (preguntando) return false; preguntando = true;
  try { if (!(await pregunta(faltan, para, cuanto(await nativo.modelos.lista(), faltan)))) { faltan.forEach((k) => dichos.add(k)); return false; } } finally { preguntando = false; }
  return bajar(faltan);
}
const pregunta = (faltan, para, b) => new Promise((listo) => {
  const d = el('dialog', { className: 'dialogo pide-modelo' }), boton = (t, x, f) => el('button', { type: 'button', className: x, textContent: t, onclick: f }); let si = false;
  d.append(el('div', { className: 'cuerpo-modelo' }, el('h2', { textContent: '¿Descargo lo que falta?' }), el('p', { textContent: `Para ${para} ${faltan.length > 1 ? `hacen falta ${faltan.length} modelos` : 'hace falta un modelo'} de IA que aún no tienes.` }), el('ul', {}, ...faltan.map((k) => el('li', {}, el('b', { textContent: MODELOS[k][0] })))), el('p', { className: 'nota', textContent: `Son ${peso(b)}, de la página de Aurora Aleli en GitHub. Se bajan una sola vez y después funcionan sin Internet. Tus fotos no salen de tu PC.` })),
    el('footer', {}, boton('Ahora no', 'boton borde', () => d.close()), boton(`Descargar ${peso(b)}`, 'boton principal', () => { si = true; d.close(); })));
  d.addEventListener('keydown', (e) => e.stopPropagation()); d.addEventListener('close', () => { d.remove(); listo(si); }); document.body.append(d); d.showModal(); d.querySelector('.principal').focus();
});

/** Apartado de Preferencias: qué hay, qué falta y cuánto ocupa. */
export function panelModelos(caja) {
  const pinta = async () => {
    if (!nativo.esPrograma) return caja.replaceChildren(el('p', { textContent: 'Los modelos de IA funcionan en el programa de Windows.' }));
    const l = await nativo.modelos.lista(), faltan = Object.keys(MODELOS).filter((k) => !l.modelos[k].listo), b = (t, f, x = {}) => el('button', { type: 'button', className: 'boton borde', textContent: t, onclick: f, ...x });
    const fila = (k) => {
      const m = l.modelos[k], baja = bajando?.cuales.includes(k);
      const q = m.listo ? b('Quitar', async () => { if (!q.dataset.si) { q.dataset.si = 1; q.textContent = '¿Seguro?'; setTimeout(() => { if (q.isConnected) { delete q.dataset.si; q.textContent = 'Quitar'; } }, 4000); return; } q.disabled = true; try { await nativo.modelos.quitar(k); } catch (e) { avisar(String(e?.message ?? e)); } await ia.refrescar(); avisa(); }) : baja ? b('Cancelar', () => nativo.modelos.cancelar(), { className: 'boton borde va-bajando' }) : b('Descargar', () => bajar([k]), { disabled: !!bajando });
      q.setAttribute('aria-label', `${q.textContent}: ${MODELOS[k][0]}`); return el('div', { className: 'copia' }, el('div', {}, el('b', { textContent: MODELOS[k][0] }), el('small', { textContent: `${MODELOS[k][1]} ${m.listo ? `Ocupa ${peso(m.pesa)}.` : `Son ${peso(m.baja)}.`}` })), q);
    };
    caja.replaceChildren(el('p', { textContent: 'Algunas funciones usan modelos de IA que trabajan en tu PC. Descarga los que vayas a usar: la app también te los ofrece cuando hacen falta.' }), el('div', { className: 'lista-copias' }, ...Object.keys(MODELOS).map(fila)),
      faltan.length > 1 ? el('div', { className: 'fila' }, b(`Descargar todos (${peso(cuanto(l, faltan))})`, () => bajar(faltan), { className: 'boton principal', disabled: !!bajando })) : '', el('p', { className: 'nota', textContent: 'Se descargan de la página de Aurora Aleli en GitHub y se comprueban antes de usarse. Tus fotos no salen de tu PC.' }));
  };
  let clave; const otra = () => { if (!caja.isConnected) return; const k = JSON.stringify(bajando?.cuales ?? 0); if (bajando?.de) for (const q of caja.querySelectorAll('.va-bajando')) q.textContent = `Cancelar (${Math.floor((bajando.v / bajando.de) * 100)} %)`; if (k !== clave || !bajando) { clave = k; pinta().catch((e) => avisar(String(e?.message ?? e))); } };
  if (!caja.dataset.oye) { caja.dataset.oye = 1; eventos.addEventListener('cambio', otra); } return pinta();
}
