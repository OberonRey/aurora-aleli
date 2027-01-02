// Ventana de preferencias: atajos de teclado, copias de seguridad y los datos de quien firma las fotos.
import * as nativo from './nativo.js';
import * as almacen from './almacen.js';
import { el, opciones } from './controles.js';
import { panelModelos } from './modelos.js';
import { panelVersion } from './version.js';

export const ATAJOS = [
  ['En toda la app', [['Alt + 1 … 7', 'Cambiar de sala'], ['F1', 'Ver estos atajos'], ['?', 'Preguntar a la ayuda'], ['Ctrl + Z · Ctrl + Y', 'Deshacer y rehacer'], ['Esc', 'Cerrar o soltar la herramienta']]],
  ['Clasificar, en Biblioteca y Revelar', [['P', 'Elegir'], ['X', 'Rechazar'], ['U', 'Quitar la marca'], ['← →', 'Foto anterior o siguiente']]],
  ['Biblioteca', [['0 … 5', 'Estrellas'], ['Espacio', 'Ver en grande, o comparar de 2 a 4 fotos'], ['Intro', 'Revelar'], ['Ctrl + A', 'Elegir todas'], ['Ctrl + C · Ctrl + V', 'Copiar y pegar el revelado'], ['F5', 'Volver a leer las carpetas']]],
  ['Revelar', [['Ctrl + O', 'Abrir foto'], ['Ctrl + E', 'Exportar'], ['Ctrl + S', 'Guardar en Lightroom'], ['0 · 1', 'Ver entera · Ver al 100 %'], ['A', 'Mantener para ver el original'], ['D', 'Dividir: original y revelado'], ['H', 'Historial de pasos'], ['F', 'Ver solo la foto'], ['T', 'Mostrar u ocultar la tira de abajo'], ['J', 'Señalar lo quemado y lo negro'], ['O', 'Ver la zona en rojo'], ['Mayús + rueda', 'Tamaño del pincel']]],
  ['Ver y comparar', [['Z', 'Zoom al 100 %'], ['Tab', 'Pasar a la otra foto'], ['Mayús + arrastrar', 'Mover solo una']]],
  ['Vídeo', [['Espacio', 'Reproducir'], ['S', 'Cortar por la aguja'], ['Ctrl + D', 'Duplicar'], ['Supr', 'Quitar']]],
];
const fecha = (t) => { const d = new Date(t); return isNaN(d) ? '' : d.toLocaleString('es', { day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit' }); };
const cuantos = (n, uno, varios) => `${n} ${n === 1 ? uno : varios}`;

/** `apartado`: atajos, copias, firma, lightroom, modelos o version. */
export async function abrirPreferencias(apartado = 'atajos', { avisar }) {
  if (document.querySelector('dialog.preferencias')) return;
  const p = await almacen.cargar('preferencias', {}), d = el('dialog', { className: 'dialogo preferencias' }), b = (t, f, x = {}) => el('button', { type: 'button', className: 'boton borde', textContent: t, onclick: f, ...x });
  const atajos = el('div', { className: 'atajos' }, ...ATAJOS.map(([t, l]) => el('section', {}, el('h3', { textContent: t }), el('dl', {}, ...l.flatMap(([k, q]) => [el('dt', {}, ...k.split(' · ').flatMap((x, i) => [...(i ? [' '] : []), el('kbd', { textContent: x })])), el('dd', { textContent: q })])))));

  const a = (p.autor ??= { nombre: '', derechos: '' }), campo = (k, t, ayuda) => { const i = el('input', { className: 'campo', maxLength: 120, value: a[k] ?? '', placeholder: ayuda, oninput: () => { a[k] = i.value.trim(); almacen.guardar('preferencias'); } }); return el('label', { className: 'etiqueta' }, t, i); };
  const firma = el('div', { className: 'hueco' }, el('p', { textContent: 'Estos datos se guardan dentro de las fotos que exportes. Puedes quitarlos en el menú Exportar.' }), campo('nombre', 'Autoría', 'Tu nombre o el de tu estudio'), campo('derechos', 'Derechos', `© ${new Date().getFullYear()} Tu nombre`), el('p', { className: 'nota', textContent: 'La marca de agua, que sí se ve en la foto, se pone en el menú Exportar.' }));

  const lista = el('div', { className: 'lista-copias' }); let seguro = '';
  const recupera = async (nombre, boton, texto) => {
    if (seguro !== (nombre || '-')) { seguro = nombre || '-'; const t = boton.textContent; boton.textContent = '¿Seguro? Pulsa otra vez'; setTimeout(() => { if (boton.isConnected) { boton.textContent = t; seguro = ''; } }, 5000); return; }
    seguro = ''; boton.textContent = texto;
    try { await almacen.vaciar(); const r = await nativo.recuperarCopia(nombre); if (!r) return; almacen.congelar(); sessionStorage.setItem('recuperada', `${cuantos(r.revelados, 'revelado recuperado', 'revelados recuperados')}.`); location.reload(); } catch (e) { avisar(String(e?.message ?? e)); }
  };
  const copias = el('div', { className: 'hueco' });
  async function pintaCopias() {
    if (!nativo.esPrograma) return copias.replaceChildren(el('p', { textContent: 'Las copias funcionan en el programa de Windows.' }));
    const l = await nativo.listaCopias(), otra = b('Recuperar de una carpeta…', () => recupera('', otra, 'Recuperar de una carpeta…'));
    lista.replaceChildren(...l.map((c) => { const q = b('Recuperar', () => recupera(c.nombre, q, 'Recuperar')); return el('div', { className: 'copia' }, el('div', {}, el('b', { textContent: fecha(c.fecha) }), el('small', { textContent: `${cuantos(c.revelados, 'revelado', 'revelados')}, ${cuantos(c.estrellas, 'foto con estrellas', 'fotos con estrellas')}${/antes/.test(c.nombre) ? '. Antes de recuperar otra copia' : ''}` })), q); }));
    copias.replaceChildren(el('p', { textContent: 'Aurora Aleli guarda una copia de tus revelados, estrellas y proyectos cada día que la abres, y conserva las últimas diez.' }), l.length ? lista : el('p', { className: 'nota', textContent: 'Aún no hay ninguna. La primera se hará la próxima vez que abras el programa.' }),
      el('h3', { textContent: 'Copia en otro disco' }), el('p', { textContent: 'Las copias de arriba están en este mismo disco. Guarda una fuera de vez en cuando, por ejemplo en un disco externo. No incluye las fotos originales.' }),
      el('div', { className: 'fila' }, b('Guardar una copia…', async () => { try { await almacen.vaciar(); const n = await nativo.guardarCopia(); if (n) avisar(`Copia guardada en «${n}».`); } catch (e) { avisar(String(e?.message ?? e)); } }, { className: 'boton principal' }), otra), el('p', { className: 'nota', textContent: 'Al recuperar una copia, lo que tienes ahora se guarda antes y aparece en la lista.' }));
  }

  const lr = el('div', { className: 'hueco' });
  async function pintaLightroom() {
    if (!nativo.esPrograma) return lr.replaceChildren(el('p', { textContent: 'La conexión con Lightroom funciona en el programa de Windows.' }));
    const s = await nativo.lightroom.estado(), q = b(s.conectado ? 'Desconectar' : 'Conectar con Lightroom', async () => { q.disabled = true; try { await nativo.lightroom.conectar(!s.conectado); avisar(s.conectado ? 'Lightroom desconectado.' : 'Conectado. Cierra Lightroom y vuelve a abrirlo.'); await pintaLightroom(); } catch (e) { q.disabled = false; avisar(String(e?.message ?? e)); } }, { className: s.conectado ? 'boton borde' : 'boton principal', disabled: !s.hay });
    const paso = (t, d) => el('section', {}, el('h3', { textContent: t }), el('p', { textContent: d }));
    // Retomar una foto devuelta: se guarda cómo llegó, hasta el espacio que se elija.
    const p = await almacen.cargar('preferencias', {}), cuanto = el('p', { className: 'nota' }), cuenta = async (v) => { const n = await nativo.lightroom.partidas(v); cuanto.textContent = n < 0.01 ? 'Ahora no ocupan nada.' : `Ahora ocupan ${n.toFixed(n < 1 ? 2 : 1).replace('.', ',')} GB.`; quitar.disabled = n < 0.01; }, quitar = b('Borrar las guardadas', () => { if (quitar.dataset.si) { delete quitar.dataset.si; quitar.textContent = 'Borrar las guardadas'; return cuenta(true); } quitar.dataset.si = 1; quitar.textContent = '¿Borrarlas? No se podrán retomar'; });
    const o = opciones('Espacio máximo', [[0, 'No guardar'], [5, '5 GB'], [10, '10 GB'], [30, '30 GB'], [100, '100 GB']], (v) => { p.partidas = v; almacen.guardar('preferencias'); o.poner(v); }); o.poner(p.partidas ?? 10); await cuenta(false);
    const ret = paso('Retomar una foto ya devuelta', 'Vuelve a mandarla con Editar en › Aurora Aleli y elige «Editar original». Se abre la foto de partida con sus ajustes y sus capas, sin revelar encima de lo revelado. Para eso se guarda una copia de cómo llegó; al llegar al máximo se borran las más antiguas.'); ret.append(o.caja, cuanto, el('div', { className: 'fila' }, quitar));
    lr.replaceChildren(el('p', { textContent: !s.hay ? 'No encuentro Lightroom Classic en este PC. Instálalo y ábrelo una vez antes de conectarlo.' : s.conectado ? 'Lightroom Classic está conectado. Si lo tenías abierto al conectarlo, ciérralo y vuelve a abrirlo.' : 'Conéctalo para enviar fotos desde Lightroom Classic y que vuelvan a tu catálogo.' }), el('div', { className: 'fila' }, q),
      paso('Con lo que ya has hecho en Lightroom', 'Clic derecho en la foto › Editar en › Aurora Aleli. Lightroom crea una copia con tus ajustes y Aurora Aleli guarda en ella.'),
      paso('Desde el RAW original', 'En Lightroom, Biblioteca › Extras de plugin › Revelar los originales en Aurora Aleli. No usa los ajustes de Lightroom. La foto revelada se añade al catálogo junto a la original, que no se toca.'),
      ret,
      el('p', { className: 'nota', textContent: 'Funciona con Lightroom Classic. El Lightroom de la nube no permite conectar otros programas de esta forma.' }));
  }

  const mod = el('div', { className: 'hueco' }), ver = el('div', { className: 'hueco' });
  const H = { atajos: ['Atajos de teclado', atajos], copias: ['Copias de seguridad', copias], firma: ['Autoría', firma], lightroom: ['Lightroom', lr], modelos: ['Modelos de IA', mod], version: ['Actualizaciones', ver] }, tabs = el('div', { className: 'pestanas' }), cuerpo = el('div', { className: 'cuerpo-preferencias' });
  const ve = (k) => { for (const q of tabs.children) q.setAttribute('aria-selected', q.dataset.k === k); cuerpo.replaceChildren(H[k][1]); cuerpo.scrollTop = 0; if (k === 'lightroom') pintaLightroom().catch((e) => avisar(String(e?.message ?? e))); const falla = (e) => avisar(String(e?.message ?? e)); if (k === 'modelos') panelModelos(mod).catch(falla); if (k === 'version') panelVersion(ver, avisar).catch(falla); if (k === 'copias') pintaCopias().catch((e) => avisar(String(e?.message ?? e))); };
  for (const [k, [t]] of Object.entries(H)) { const q = el('button', { type: 'button', textContent: t, onclick: () => ve(k) }); q.dataset.k = k; q.setAttribute('role', 'tab'); tabs.append(q); } tabs.setAttribute('role', 'tablist');
  d.append(el('header', {}, el('h2', { textContent: 'Preferencias' }), b('Cerrar', () => d.close(), { className: 'boton' })), tabs, cuerpo);
  d.addEventListener('keydown', (e) => e.stopPropagation()); d.addEventListener('pointerdown', (e) => { if (e.target === d) d.close(); }); d.addEventListener('close', () => d.remove()); document.body.append(d); d.showModal(); ve(apartado);
}
