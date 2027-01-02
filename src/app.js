// Arranque y paso de una sala a otra. Cada sala se carga la primera vez que se abre.
import * as nativo from './nativo.js';
import * as revelar from './revelar.js';
import { alFallar, vaciar, cargar, guardar } from './almacen.js';
import { ponerFondo } from './motor/motor.js';
import { avisar } from './avisos.js';
import { el } from './controles.js';
import { cargarMarcas, crearMarcador, marcar, teclaMarca } from './marcas.js';
import { abrirPreferencias } from './preferencias.js';
import { crearVuelta } from './vuelta.js';
import { alArrancar } from './version.js';

const $ = (id) => document.getElementById(id);
const SALAS = [['biblioteca', 'Biblioteca'], ['revelar', 'Revelar'], ['referencias', 'Referencias'], ['tablero', 'Tablero'], ['crear', 'Crear'], ['video', 'Vídeo'], ['calendario', 'Calendario']];
const CREAR = [['publicacion', 'Publicación'], ['collage', 'Collage'], ['mockups', 'Mockups'], ['libro', 'Libro']]; let ultimaCrear = 'publicacion';
const pestana = (id) => (CREAR.some(([k]) => k === id) ? 'crear' : id), secciones = [...SALAS.map(([k]) => k).filter((k) => k !== 'crear'), ...CREAR.map(([k]) => k)];
for (const k of secciones) if (k !== 'revelar') { const s = el('div', { className: 'sala', id: `sala-${k}`, hidden: true }); $('aviso').before(s); }
const subs = CREAR.map(([id, texto]) => { const b = el('button', { type: 'button', textContent: texto, onclick: () => ir(id) }); b.setAttribute('role', 'tab'); b.setAttribute('aria-controls', `sala-${id}`); $('subsalas').append(b); return [id, b]; });
const listas = {}; let actual = '';
const botones = SALAS.map(([id, texto], i) => {
  const b = el('button', { type: 'button', textContent: texto, title: `${texto} (Alt+${i + 1})`, onclick: () => ir(id) }); b.setAttribute('role', 'tab'); if (id !== 'crear') b.setAttribute('aria-controls', `sala-${id}`); $('salas').append(b); return [id, b];
});
$('salas').addEventListener('keydown', (e) => { const d = { ArrowRight: 1, ArrowLeft: -1 }[e.key]; if (!d) return; e.preventDefault(); const i = botones.findIndex(([k]) => k === pestana(actual)), q = botones[(i + d + botones.length) % botones.length]; ir(q[0]); q[1].focus(); });

const acciones = {
  avisar, ir: (s) => ir(s),
  async revelarFoto(id) { try { const f = await nativo.deBiblioteca(id); await ir('revelar'); await revelar.abrir(f); } catch (e) { avisar(e?.message ?? String(e)); } },
};
/** Fotos de la biblioteca en el orden que se ve allí, para pasar de una a otra sin salir de Revelar. */
const vuelta = crearVuelta({ ir: (s) => ir(s) });
let orden = [], abierta = null;
async function leerOrden() {
  if (!nativo.esPrograma) return; const v = listas.biblioteca?.vistas?.();
  if (v?.length) orden = v; else if (!orden.length || (abierta && !orden.some((x) => x.id === abierta))) orden = (await nativo.listarFotos().catch(() => ({ fotos: [] }))).fotos.sort((a, b) => (b.meta?.fecha || '').localeCompare(a.meta?.fecha || '') || a.nombre.localeCompare(b.nombre, 'es', { numeric: true }));
  const i = orden.findIndex((x) => x.id === abierta); $('vecinas').hidden = i < 0; marcador.poner(i < 0 ? null : abierta); $('puesto').textContent = `${i + 1} de ${orden.length}`; $('previa').disabled = i <= 0; $('siguiente').disabled = i >= orden.length - 1;
  if (document.body.classList.contains('vacia')) recientes();
}
function recientes() {
  const l = orden.slice(0, 8); $('recientes').hidden = !l.length; if (!l.length || $('recientes').children.length) return;
  $('recientes').append(el('h3', { textContent: 'De tu biblioteca' }), el('div', {}, ...l.map((x) => { const b = el('button', { type: 'button', title: x.nombre, ariaLabel: `Revelar ${x.nombre}`, onclick: () => acciones.revelarFoto(x.id) }), im = el('img', { alt: '', src: nativo.urlFoto(x.id), onerror: () => b.remove() }); b.append(im); return b; })));
}
let pasando = false;
async function pasar(d) { const i = orden.findIndex((x) => x.id === abierta), q = orden[i + d]; if (i < 0 || !q || pasando) return; pasando = true; try { await acciones.revelarFoto(q.id); } finally { pasando = false; } }
const marcador = crearMarcador(); $('marcador').replaceWith(marcador.caja); marcador.poner(null);
$('previa').onclick = () => pasar(-1); $('siguiente').onclick = () => pasar(1);
$('sola').onclick = () => soloFoto(true);
revelar.eventos.addEventListener('abierta', (e) => { abierta = e.detail?.id ?? null; leerOrden(); });
/** Solo la foto, sin paneles. */
function soloFoto(si = !document.body.classList.contains('solo')) { if (si && document.body.classList.contains('vacia')) return; document.body.classList.toggle('solo', si); avisar(si ? 'Pulsa F o Esc para volver.' : ''); }

async function ir(id) {
  if (id === 'crear') id = ultimaCrear; if (id === actual) return; const antes = actual, p = pestana(id); actual = id; if (p === 'crear') ultimaCrear = id;
  for (const [l, q] of [[botones, p], [subs, id]]) for (const [k, b] of l) { b.setAttribute('aria-selected', k === q); b.tabIndex = k === q ? 0 : -1; }
  vuelta.sala(id);
  for (const k of secciones) $(`sala-${k}`).hidden = k !== id; $('subsalas').hidden = p !== 'crear'; document.body.classList.toggle('con-subs', p === 'crear');
  $('barra-revelar').hidden = id !== 'revelar'; $('barra-sala').hidden = id === 'revelar'; for (const h of $('barra-sala').children) h.hidden = h.dataset.sala !== id;
  if (antes === 'revelar') revelar.mostrar(false); else listas[antes]?.mostrar?.(false);
  if (id === 'revelar') { revelar.mostrar(true); return leerOrden(); } soloFoto(false);
  if (!listas[id]) {
    const barra = el('div', { className: 'herramientas' }); barra.dataset.sala = id; $('barra-sala').append(barra);
    try { const m = await import(`./salas/${id}.js`); listas[id] = await m.montar($(`sala-${id}`), barra, acciones); } catch (e) { console.error(e); barra.remove(); $(`sala-${id}`).replaceChildren(); avisar(`No se pudo abrir ${id}. ${e?.message ?? e}`); return; }
  }
  if (actual === id) await listas[id]?.mostrar?.(true);
}

document.addEventListener('keydown', (e) => {
  if (e.altKey && !e.ctrlKey && e.key >= '1' && e.key <= '7') { e.preventDefault(); return ir(SALAS[e.key - 1][0]); }
  if (/^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName) && e.target.type !== 'range' && !(e.ctrlKey && 'oe'.includes(e.key.toLowerCase()))) return;
  if (e.ctrlKey && e.key.toLowerCase() === 's') { e.preventDefault(); vuelta.guardar(); return; }
  if (e.key === '?' && !document.querySelector('dialog[open]')) { e.preventDefault(); return pedirAyuda(); }
  if (e.key === 'F1') { e.preventDefault(); return abrirPreferencias('atajos', { avisar }); }
  if (actual === 'revelar' && !e.ctrlKey && !e.altKey && !e.metaKey && !document.querySelector('dialog[open]')) {
    const m = teclaMarca(e.key.toLowerCase()); if (m !== null && abierta && !$('vecinas').hidden && !e.repeat) return marcar([abierta], m);
    const d = { ArrowLeft: -1, ArrowRight: 1 }[e.key]; if (d && (e.target === document.body || e.target.id === 'lienzo')) { e.preventDefault(); return pasar(d); }
    if (e.key.toLowerCase() === 'f' && !e.repeat) return soloFoto(); if (e.key === 'Escape' && document.body.classList.contains('solo')) return soloFoto(false);
  }
  if (actual === 'revelar') revelar.tecla(e); else listas[actual]?.tecla?.(e);
});
/** Tema de la interfaz: «oscuro» o «retro». Solo cambia los mandos; la foto siempre se ve sobre un gris neutro. */
function ponerTema(t) {
  const retro = t !== 'oscuro'; if (retro) document.documentElement.dataset.tema = 'retro'; else delete document.documentElement.dataset.tema;
  document.querySelector('meta[name="color-scheme"]').content = retro ? 'light' : 'dark'; ponerFondo(retro ? 0x6f / 255 : 0.09);
  $('tema').title = $('tema').ariaLabel = retro ? 'Cambiar al tema oscuro' : 'Cambiar al tema retro';
}
/** La burbuja de ayuda se carga la primera vez que se abre. */
let burbuja = null;
async function pedirAyuda() {
  try { burbuja ??= import('./ayuda/burbuja.js').then((m) => m.crearAyuda($('ayuda'), { ir, sala: () => actual, llevarA: revelar.llevarA, preferencias: (a) => abrirPreferencias(a, { avisar }), avisar })); (await burbuja).alternar(); } catch (e) { burbuja = null; console.error(e); avisar(`No se pudo abrir la ayuda. ${e?.message ?? e}`); }
}
$('ayuda').onclick = pedirAyuda;
$('preferencias').onclick = () => abrirPreferencias('atajos', { avisar });
$('tema').onclick = async () => { const p = await cargar('preferencias', {}); p.tema = p.tema === 'oscuro' ? 'retro' : 'oscuro'; ponerTema(p.tema); guardar('preferencias'); dispatchEvent(new Event('resize')); };
let dentro = 0;
const conArchivos = (e) => !nativo.esPrograma && e.dataTransfer?.types.includes('Files');
addEventListener('dragenter', (e) => { if (conArchivos(e)) { dentro++; document.body.classList.add('suelta'); } });
addEventListener('dragleave', (e) => { if (conArchivos(e) && --dentro <= 0) { dentro = 0; document.body.classList.remove('suelta'); } });
addEventListener('dragover', (e) => { if (conArchivos(e)) e.preventDefault(); });
const recibir = async (f) => { await ir('revelar'); revelar.abrir(f); };
addEventListener('drop', (e) => { if (!conArchivos(e)) return; e.preventDefault(); dentro = 0; document.body.classList.remove('suelta'); const f = [...e.dataTransfer.files].find((x) => x.type.startsWith('image/')); if (f) recibir(f); });
addEventListener('paste', (e) => { const f = [...(e.clipboardData?.files ?? [])].find((x) => x.type.startsWith('image/')); if (!f) return; if (listas[actual]?.pegar) listas[actual].pegar([...e.clipboardData.files].filter((x) => x.type.startsWith('image/'))); else if (['revelar', 'biblioteca'].includes(actual)) recibir(f); });
if (nativo.esPrograma) nativo.alSoltar((si) => document.body.classList.toggle('suelta', si), async (l) => { if (listas[actual]?.recibir) return listas[actual].recibir(l); recibir(l[0]); }, async (n) => { await ir('biblioteca'); await listas.biblioteca?.recargar?.(); avisar(`Carpeta añadida: ${n}.`); });
addEventListener('error', (e) => console.error(e.message));
alFallar(avisar);

if (new URLSearchParams(location.search).has('medir')) window.__medir = { ...revelar.medicion, ayuda: async () => (await burbuja)?.medicion, pedirAyuda, acciones, vuelta: vuelta.medicion, abrir: revelar.abrir, ir, listas, vaciar };
try {
  ponerTema((await cargar('preferencias', {})).tema); await cargarMarcas(); await revelar.iniciar(); await ir('revelar');
  nativo.alRecibir(() => vuelta.recoger().catch((e) => avisar(String(e?.message ?? e)))); await vuelta.recoger();
  document.body.dataset.lista = 'si'; const r = sessionStorage.getItem('recuperada'); if (r) { sessionStorage.removeItem('recuperada'); avisar(r); }
  setTimeout(() => alArrancar(avisar).catch((e) => console.error(e)), 2500);
} catch (e) { console.error(e); avisar(`Aurora Aleli no pudo arrancar. ${e?.message ?? e}`, true); }
