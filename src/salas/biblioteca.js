// Biblioteca: tus carpetas de fotos, con estrellas, filtros y trabajo por lotes. Los originales no se tocan.
import { juntarZonas } from '../zonas.js';
import * as nativo from '../nativo.js';
import * as almacen from '../almacen.js';
import { el, icono, opciones } from '../controles.js';
import { AJUSTES, cargarPeliculas } from '../motor/motor.js';
import { peliculaDe } from '../motor/capas.js';
import { PELICULAS, porId } from '../motor/peliculas.js';
import { FORMATOS } from '../motor/exportar.js';
import { crearOpcionesSalida, eventos, nombreSalida, opcionesSalida, salidaPara, ponerAjustes, fotoAbierta } from '../revelar.js';
import { mini } from '../minis.js';
import { cerrarTaller, conFoto } from '../taller.js';
import { dialogoIgualar } from '../igualar-fotos.js';
import { cambios, estrellasDe as valor, marcaDe, marcar as ponerMarca, puntuar, teclaMarca, SI, NO } from '../marcas.js';
import { comparar } from '../comparar.js';
import { necesita } from '../mascaras.js';
import { pedir } from '../modelos.js';
import { ES_RAW } from '../entrada.js';

const ORDEN = [['reciente', 'Más recientes'], ['antigua', 'Más antiguas'], ['nombre', 'Nombre'], ['estrellas', 'Estrellas'], ['camara', 'Cámara']];
const MES = new Intl.DateTimeFormat('es', { month: 'long', year: 'numeric' });
const camara = (m) => [m?.marca, m?.modelo].filter(Boolean).join(' ') || 'Sin datos de cámara';

export async function montar(raiz, barra, { avisar, revelarFoto }) {
  if (!nativo.esPrograma) { raiz.append(el('div', { className: 'vacio' }, el('h2', { textContent: 'La biblioteca funciona en el programa' }), el('p', { textContent: 'Abre Aurora Aleli en Windows para organizar tus carpetas.' }))); return {}; }
  const versionesDe = await almacen.cargar('versiones', {}), prefs = await almacen.cargar('preferencias', {}), recetas = await almacen.recetas();
  const f = { orden: 'reciente', carpeta: -1, minimo: 0, camara: '', estado: '', marca: '', texto: '', ...prefs.filtro }; f.texto = ''; let ancho = prefs.ancho ?? 210;
  let datos = { carpetas: [], fotos: [] }, vistas = [], sel = new Set(), ancla = null, foco = null, copiada = null; const versiones = {};

  // Lateral
  const carpetas = el('div', { className: 'lista' }), camaras = el('select', { className: 'campo', onchange: () => { f.camara = camaras.value; pintar(); } }); camaras.setAttribute('aria-label', 'Cámara');
  const minimo = opciones('Estrellas', [[0, 'Todas'], [1, '1+'], [2, '2+'], [3, '3+'], [4, '4+'], [5, '5']], (v) => { f.minimo = v; pintar(); }); minimo.caja.classList.add('por-estrellas');
  const estado = opciones('Estado', [['', 'Todas'], ['si', 'Reveladas'], ['no', 'Sin revelar']], (v) => { f.estado = v; pintar(); });
  const marca = opciones('Marca', [['', 'Todas'], ['1', 'Elegidas'], ['0', 'Sin marcar'], ['-1', 'Rechazadas']], (v) => { f.marca = v; pintar(); });
  const datosFoto = el('div', { className: 'datos-foto' }), rehacer = el('button', { type: 'button', className: 'boton borde', hidden: true, onclick: () => rehacerVistas() });
  const lateral = el('aside', { className: 'lateral' }, el('h3', { textContent: 'Carpetas' }), carpetas, el('button', { type: 'button', className: 'boton borde', textContent: 'Añadir carpeta', onclick: anadir }), el('hr'), marca.caja, minimo.caja, estado.caja, el('div', { className: 'opciones' }, el('span', { textContent: 'Cámara' }), camaras), rehacer, datosFoto);
  // Rejilla
  const fondo = el('div', { className: 'fondo-rejilla', tabIndex: 0 }), rejilla = el('div', { className: 'capa-rejilla' }); fondo.append(rejilla); fondo.setAttribute('role', 'listbox'); fondo.setAttribute('aria-multiselectable', 'true'); fondo.setAttribute('aria-label', 'Fotos');
  const pie = el('div', { className: 'pie-lote', hidden: true });
  raiz.classList.add('biblioteca'); raiz.append(lateral, el('div', { className: 'centro' }, fondo, pie));
  // Barra
  const cuenta = el('span', { className: 'nota' }), buscar = el('input', { type: 'search', className: 'campo buscar', placeholder: 'Buscar por nombre', oninput: () => { f.texto = buscar.value.toLowerCase(); pintar(); } }); buscar.setAttribute('aria-label', 'Buscar por nombre'); buscar.addEventListener('keydown', (e) => e.stopPropagation());
  const orden = el('select', { className: 'campo', onchange: () => { f.orden = orden.value; pintar(); } }, ...ORDEN.map(([v, t]) => new Option(t, v))); orden.setAttribute('aria-label', 'Orden');
  const tam = el('input', { type: 'range', min: 130, max: 380, value: ancho, title: 'Tamaño de las miniaturas', oninput: () => { ancho = +tam.value; prefs.ancho = ancho; almacen.guardar('preferencias'); disponer(); } }); tam.setAttribute('aria-label', 'Tamaño de las miniaturas');
  barra.append(cuenta, el('span', { className: 'hueco-flexible' }), buscar, orden, tam, el('button', { type: 'button', className: 'boton', textContent: 'Actualizar', title: 'Volver a leer las carpetas (F5)', onclick: () => recargar() }));

  async function anadir() { try { if (await nativo.anadirCarpeta()) await recargar(); } catch (e) { avisar(String(e?.message ?? e)); } }
  let turno = 0;
  async function recargar() {
    const mio = ++turno; cuenta.textContent = 'Leyendo carpetas…'; const d = await nativo.listarFotos(); if (mio !== turno) return;
    datos = d; if (f.carpeta >= datos.carpetas.length) f.carpeta = -1; sel = new Set([...sel].filter((id) => datos.fotos.some((x) => x.id === id))); lado(); pintar();
    // Los datos de cámara llegan por tandas; la rejilla ya se puede usar mientras tanto.
    const faltan = datos.fotos.filter((x) => !x.meta), porIdFoto = new Map(datos.fotos.map((x) => [x.id, x]));
    for (let i = 0; i < faltan.length; i += 64) { const m = await nativo.metadatos(faltan.slice(i, i + 64).map((x) => x.id)); if (mio !== turno) return; for (const [id, v] of Object.entries(m)) porIdFoto.get(id).meta = v; if (i + 64 < faltan.length) cuenta.textContent = `Leyendo datos: ${i + 64} de ${faltan.length}`; }
    if (faltan.length) { lado(); pintar(); }
  }
  function lado() {
    const fila = (i, n, k, t) => { const b = el('button', { type: 'button', className: 'fila-lista', title: t ?? '', onclick: () => { f.carpeta = i; lado(); pintar(); } }, el('span', { textContent: n }), el('small', { textContent: k })); b.setAttribute('aria-pressed', f.carpeta === i); return b; };
    carpetas.replaceChildren(fila(-1, 'Todas las fotos', datos.fotos.length), ...datos.carpetas.map((c, i) => el('div', { className: 'con-quitar' }, fila(i, c.nombre, c.existe ? c.fotos : 'no está', c.ruta), el('button', { type: 'button', className: 'quitar', title: 'Quitar de la biblioteca. No borra nada del disco', textContent: '×', ariaLabel: `Quitar ${c.nombre} de la biblioteca`, onclick: async () => { await nativo.quitarCarpeta(i); f.carpeta = -1; recargar(); } }))));
    const cs = [...new Set(datos.fotos.filter((x) => x.meta).map((x) => camara(x.meta)))].sort(); if (f.camara && !cs.includes(f.camara)) f.camara = ''; camaras.replaceChildren(new Option('Todas', ''), ...cs.map((c) => new Option(c, c))); camaras.value = f.camara;
  }

  function pintar() {
    minimo.poner(f.minimo); marca.poner(f.marca); estado.poner(f.estado); const sinVista = datos.fotos.filter((x) => recetas[x.id] && !x.revelada && !versiones[x.id]).length; rehacer.hidden = !sinVista; rehacer.textContent = `Rehacer ${sinVista} ${sinVista === 1 ? 'miniatura' : 'miniaturas'}`; orden.value = f.orden; prefs.filtro = { ...f, texto: '' }; almacen.guardar('preferencias');
    const fecha = (x) => x.meta?.fecha || '', nom = (a, b) => a.nombre.localeCompare(b.nombre, 'es', { numeric: true });
    const cmp = { reciente: (a, b) => fecha(b).localeCompare(fecha(a)) || nom(a, b), antigua: (a, b) => (fecha(a) || '9').localeCompare(fecha(b) || '9') || nom(a, b), nombre: nom, estrellas: (a, b) => valor(b.id) - valor(a.id) || nom(a, b), camara: (a, b) => camara(a.meta).localeCompare(camara(b.meta), 'es') || fecha(b).localeCompare(fecha(a)) }[f.orden];
    vistas = datos.fotos.filter((x) => (f.carpeta < 0 || x.carpeta === f.carpeta) && valor(x.id) >= f.minimo && (!f.marca || marcaDe(x.id) === +f.marca) && (!f.camara || camara(x.meta) === f.camara) && (!f.estado || !!recetas[x.id] === (f.estado === 'si')) && x.nombre.toLowerCase().includes(f.texto)).sort(cmp);
    cuenta.textContent = `${vistas.length} ${vistas.length === 1 ? 'foto' : 'fotos'}`; disponer(); lote();
  }

  // Solo existen en pantalla las celdas visibles: la rejilla va igual de bien con cien fotos que con diez mil.
  let filas = [], cols = 1, alto = 0; const celdas = new Map(), puesto = new Map();
  const grupoDe = (x) => ({ reciente: () => (x.meta?.fecha ? MES.format(new Date(x.meta.fecha)) : 'Sin fecha'), camara: () => camara(x.meta), estrellas: () => (valor(x.id) ? `${valor(x.id)} ${valor(x.id) === 1 ? 'estrella' : 'estrellas'}` : 'Sin estrellas') }[f.orden === 'antigua' ? 'reciente' : f.orden]?.() ?? '');
  function disponer() {
    const W = fondo.clientWidth - 32; if (W <= 0) return;
    cols = Math.max(1, Math.floor((W + 10) / (ancho + 10))); const w = (W - (cols - 1) * 10) / cols, h = w * 0.72 + 30; let y = 12, g = null, c = 0; filas = []; puesto.clear();
    vistas.forEach((x, i) => {
      const q = grupoDe(x); if (q !== g) { if (c) { y += h + 10; c = 0; } if (q) { filas.push({ y, h: 34, titulo: q }); y += 38; } g = q; }
      if (!c) filas.push({ y, h, i, n: 0 }); filas.at(-1).n++; puesto.set(x.id, { i, x: 16 + c * (w + 10), y, w, h }); if (++c === cols) { c = 0; y += h + 10; }
    });
    alto = y + (c ? h + 10 : 0) + 12; rejilla.style.height = `${alto}px`; for (const n of celdas.values()) n.remove(); celdas.clear(); ventana();
  }
  function ventana() {
    const a = fondo.scrollTop - 500, b = fondo.scrollTop + fondo.clientHeight + 500, viva = new Set();
    for (const r of filas) {
      if (r.y + r.h < a || r.y > b) continue;
      if (r.titulo) { const k = `t${r.y}`; viva.add(k); if (!celdas.has(k)) { const n = el('h3', { textContent: r.titulo, style: `top:${r.y}px` }); celdas.set(k, n); rejilla.append(n); } continue; }
      for (let i = r.i; i < r.i + r.n; i++) { const x = vistas[i]; viva.add(x.id); if (!celdas.has(x.id)) { const n = celda(x); celdas.set(x.id, n); rejilla.append(n); } }
    }
    for (const [k, n] of celdas) if (!viva.has(k)) { n.remove(); celdas.delete(k); }
    if (!vistas.length) { const k = 'nada'; if (!celdas.has(k)) { const n = el('div', { className: 'vacio' }, el('h2', { textContent: datos.carpetas.length ? 'Ninguna foto con estos filtros' : 'Añade tu primera carpeta' }), el('p', { textContent: datos.carpetas.length ? 'Cambia las estrellas, la cámara o el estado.' : 'También puedes arrastrarla a la ventana. Las fotos se quedan donde están.' }), datos.carpetas.length ? null : el('button', { type: 'button', className: 'boton principal', textContent: 'Añadir carpeta', onclick: anadir })); celdas.set(k, n); rejilla.append(n); } }
  }
  function celda(x) {
    const p = puesto.get(x.id), img = el('img', { decoding: 'async', draggable: false, alt: '' });
    img.onerror = () => { img.remove(); n.classList.add('rota'); }; mini(img, nativo.urlFoto(x.id, { lado: p.w * devicePixelRatio > 420 ? 1600 : 400, v: versiones[x.id] ?? 0 }));
    const est = el('div', { className: 'estrellas' }, ...[1, 2, 3, 4, 5].map((k) => el('button', { type: 'button', tabIndex: -1, textContent: '★', title: `${k} ${k === 1 ? 'estrella' : 'estrellas'}`, onclick: (e) => { e.stopPropagation(); puntuar([x.id], valor(x.id) === k ? 0 : k); } })));
    const n = el('div', { className: 'celda', id: `f-${x.id}`, title: [x.nombre, camara(x.meta), x.meta?.objetivo, x.meta?.fecha?.replace('T', ' ')].filter(Boolean).join('\n'), style: `left:${p.x}px;top:${p.y}px;width:${p.w}px;height:${p.h}px` }, el('div', { className: 'foto' }, img, recetas[x.id] ? el('i', { textContent: porId(recetas[x.id].pelicula ?? AJUSTES.pelicula).nombre + (versionesDe[x.id]?.length ? ` · ${versionesDe[x.id].length} ${versionesDe[x.id].length === 1 ? 'versión' : 'versiones'}` : '') }) : null, el('span', { className: 'marca-foto' })), el('div', { className: 'pie' }, el('span', { textContent: x.nombre }), est));
    n.setAttribute('role', 'option'); marcar(n, x.id); return n;
  }
  function marcar(n, id) { const m = marcaDe(id), q = n.querySelector('.marca-foto'); n.classList.toggle('rechazada', m < 0); q.className = `marca-foto ${m > 0 ? 'si' : m < 0 ? 'no' : ''}`; q.replaceChildren(...(m ? [icono(m > 0 ? SI : NO)] : [])); q.title = m > 0 ? 'Elegida' : m < 0 ? 'Rechazada' : ''; n.setAttribute('aria-selected', sel.has(id)); n.classList.toggle('foco', foco === id); [...n.querySelectorAll('.estrellas button')].forEach((b, i) => b.classList.toggle('on', i < valor(id))); }
  const remarcar = () => { for (const [k, n] of celdas) if (n.classList.contains('celda')) marcar(n, k); lote(); };
  cambios.addEventListener('cambio', (e) => { if (raiz.hidden) return; if (e.detail.que === 'estrellas' ? f.minimo || f.orden === 'estrellas' : f.marca) pintar(); else remarcar(); });
  function elegir(id, { rango, suma } = {}) {
    if (rango && ancla && puesto.has(ancla)) { const a = puesto.get(ancla).i, b = puesto.get(id).i; if (!suma) sel.clear(); for (let i = Math.min(a, b); i <= Math.max(a, b); i++) sel.add(vistas[i].id); }
    else if (suma) { if (sel.has(id)) sel.delete(id); else sel.add(id); ancla = id; } else { sel = new Set([id]); ancla = id; }
    foco = id; fondo.setAttribute('aria-activedescendant', `f-${id}`); const p = puesto.get(id); if (p) { if (p.y < fondo.scrollTop) fondo.scrollTop = p.y - 12; else if (p.y + p.h > fondo.scrollTop + fondo.clientHeight) fondo.scrollTop = p.y + p.h - fondo.clientHeight + 12; } ventana(); remarcar();
  }
  const de = (e) => e.target.closest('.celda')?.id.slice(2);
  fondo.addEventListener('pointerdown', (e) => { if (e.button) return; const id = de(e); if (e.target.closest('.estrellas button, .vacio')) return; if (id) elegir(id, { rango: e.shiftKey, suma: e.ctrlKey }); else if (!e.ctrlKey && e.offsetX < fondo.clientWidth) { sel.clear(); remarcar(); } });
  fondo.addEventListener('dblclick', (e) => { const id = de(e); if (id && !e.target.closest('.estrellas')) revelarFoto(id); });
  fondo.addEventListener('scroll', ventana, { passive: true }); new ResizeObserver(() => { disponer(); }).observe(fondo);

  // ---- Lote ----
  const accion = (t, h, x = {}) => el('button', { type: 'button', className: 'boton', textContent: t, onclick: h, ...x });
  const igualar = accion('Igualar…', () => igualarLote(), { title: 'Igualar la luz y el color de las fotos elegidas' }), deshace = accion('Deshacer igualado', () => deshacerIgualado(), { hidden: true }); let previas = null;
  const ver = accion('Ver', () => verGrande(), { title: 'Ver en grande. Con 2 a 4 fotos, compararlas (Espacio)' });
  const unos = el('b'), pegar = accion('Pegar revelado', () => pegarReceta()), copiar = accion('Copiar revelado', () => copiarReceta()), peli = el('select', { className: 'campo', onchange: () => { if (peli.value) aplicarATodas(() => ({ pelicula: peli.value }), true); peli.value = ''; } }, new Option('Aplicar película…', ''), ...PELICULAS.map((p) => new Option(`${p.nombre} ${p.iso}`.trim(), p.id))); peli.setAttribute('aria-label', 'Aplicar película');
  const caja = el('div', { className: 'desplegable arriba', hidden: true }), abreSalida = accion('Exportar', () => { caja.hidden = !caja.hidden; if (!caja.hidden) menuSalida.poner(); }, { className: 'boton principal' }); const menuSalida = crearOpcionesSalida(caja, 'Elegir carpeta y exportar', () => { caja.hidden = true; exportarLote(); });
  pie.append(unos, ver, copiar, pegar, igualar, deshace, peli, accion('Quitar revelado', () => aplicarATodas(() => null)), accion('Copiar originales', copiarOriginales), el('span', { className: 'hueco-flexible' }), accion('Revelar', () => revelarFoto([...sel].at(-1))), el('div', { className: 'menu' }, abreSalida, caja));
  function lote() { pie.hidden = !sel.size; pintaDatos(); ver.textContent = sel.size > 1 && sel.size < 5 ? 'Comparar' : 'Ver'; if (!sel.size) caja.hidden = true; unos.textContent = `${sel.size} ${sel.size === 1 ? 'elegida' : 'elegidas'}`; copiar.disabled = sel.size !== 1 || !recetas[[...sel][0]]; pegar.disabled = !copiada; igualar.disabled = sel.size < 2; }
  async function verGrande() { if (!vistas.length) return; const l = vistas.filter((x) => sel.has(x.id)).map((x) => x.id), id = await comparar(vistas, l.length > 1 && l.length < 5 ? l : [foco && puesto.has(foco) ? foco : l[0] ?? vistas[0].id], { avisar }); pintar(); if (puesto.has(id)) { if (l.length < 2) elegir(id); else { foco = id; remarcar(); } } fondo.focus(); }
  /** Lo que se sabe de la foto elegida, debajo de los filtros. */
  function pintaDatos() {
    const x = sel.size === 1 && datos.fotos.find((q) => sel.has(q.id)), m = x && x.meta; if (!x) return datosFoto.replaceChildren();
    const n = (v) => String(+v.toFixed(1)).replace('.', ','), l = [['Fecha', m?.fecha && new Date(m.fecha).toLocaleString('es', { dateStyle: 'medium', timeStyle: 'short' })], ['Cámara', m && [m.marca, m.modelo].filter(Boolean).join(' ')], ['Lente', m?.objetivo], ['Toma', m && [m.focal && `${Math.round(m.focal)} mm`, m.apertura && `f/${n(m.apertura)}`, m.obturacion && (m.obturacion < 0.4 ? `1/${Math.round(1 / m.obturacion)} s` : `${n(m.obturacion)} s`), m.iso && `ISO ${Math.round(m.iso)}`].filter(Boolean).join(' · ')], ['Tamaño', m?.ancho && `${m.ancho} × ${m.alto}`], ['Carpeta', datos.carpetas[x.carpeta]?.nombre]].filter((q) => q[1]);
    datosFoto.replaceChildren(el('hr'), el('h3', { textContent: x.nombre }), el('dl', {}, ...l.flatMap(([k, v]) => [el('dt', { textContent: k }), el('dd', { textContent: v })])));
  }
  /** Tras recuperar una copia faltan las miniaturas reveladas: se vuelven a hacer a partir de cada revelado. */
  async function rehacerVistas() {
    if (ocupada) return avisar('Espera a que termine el trabajo en curso.'); ocupada = true; const l = datos.fotos.filter((x) => recetas[x.id] && !x.revelada && !versiones[x.id]); let n = 0, mal = 0;
    try { await cargarPeliculas(); for (const x of l) { avisar(`Rehaciendo ${++n} de ${l.length}…`, true); try { await vistaDe(x.id); x.revelada = true; renovar(x.id); } catch (e) { console.error(e); mal++; versiones[x.id] = Date.now(); } } avisar(mal ? `${mal} ${mal === 1 ? 'foto no se pudo leer' : 'fotos no se pudieron leer'}.` : 'Miniaturas al día.'); } finally { ocupada = false; cerrarTaller(); pintar(); }
  }
  function copiarReceta() { copiada = recetas[[...sel][0]]; lote(); avisar('Revelado copiado. Elige otras fotos y pégalo.'); }
  // El encuadre, los retoques y los textos son de cada foto: no se copian.
  const PROPIOS = ['giro', 'voltear', 'angulo', 'perspV', 'perspH', 'aspecto', 'recorte', 'proporcion', 'caras', 'trazos', 'manchas', 'pielRef', 'textos', 'rotulo', 'lente', 'centroSello'];
  const pegarReceta = () => aplicarATodas(() => Object.fromEntries(Object.entries(copiada).filter(([k]) => !PROPIOS.includes(k))));
  let ocupada = false;
  async function aplicarATodas(que, suma) {
    if (ocupada) return avisar('Espera a que termine el trabajo en curso.'); ocupada = true; const ids = [...sel]; let n = 0;
    try {
      await cargarPeliculas();
      for (const id of ids) {
        const x = datos.fotos.find((q) => q.id === id), v = que(), propia = recetas[id] ?? { ...(x.raw ? { lente: true } : {}) };
        if (!v) { await almacen.ponerReceta(id, null); await nativo.guardarVista(id, null); } else { const mia = suma ? propia : Object.fromEntries(Object.entries(propia).filter(([k]) => PROPIOS.includes(k))); await almacen.ponerReceta(id, almacen.completar({ ...mia, ...v, ...(suma ? {} : { zonas: juntarZonas(propia.zonas, v.zonas) }) })); if (fotoAbierta()?.id === id) ponerAjustes(almacen.completar(recetas[id])); await vistaDe(id); }
        renovar(id); if (ids.length > 1) avisar(`${++n} de ${ids.length}`, true);
      }
      avisar(ids.length > 1 ? 'Hecho.' : '');
    } catch (e) { console.error(e); avisar(`No se pudo completar. ${e?.message ?? e}`); } finally { ocupada = false; lote(); cerrarTaller(); }
  }
  async function igualarLote() {
    if (ocupada) return avisar('Espera a que termine el trabajo en curso.'); const ids = [...sel], fotos = ids.map((id) => datos.fotos.find((x) => x.id === id)).filter(Boolean); ocupada = true;
    try {
      const r = await dialogoIgualar(fotos, { avisar }); if (!r) return; previas = {}; let n = 0;
      for (const [id, a] of r) {
        avisar(`Guardando ${++n} de ${r.length}…`, true); previas[id] = recetas[id] ?? null; await almacen.ponerReceta(id, a); if (fotoAbierta()?.id === id) ponerAjustes(almacen.completar(recetas[id])); await vistaDe(id); renovar(id);
      }
      avisar(r.length ? `${r.length} ${r.length === 1 ? 'foto igualada' : 'fotos igualadas'}.` : 'Ya estaban igualadas.'); deshace.hidden = !r.length;
    } catch (e) { console.error(e); avisar(`No se pudieron igualar. ${e?.message ?? e}`); } finally { ocupada = false; lote(); cerrarTaller(); }
  }
  async function deshacerIgualado() {
    if (ocupada || !previas) return; ocupada = true; const l = Object.entries(previas); previas = null; deshace.hidden = true;
    try { for (const [id, a] of l) { await almacen.ponerReceta(id, a && almacen.completar(a)); if (a) { if (fotoAbierta()?.id === id) ponerAjustes(almacen.completar(a)); await vistaDe(id); } else await nativo.guardarVista(id, null); renovar(id); } avisar('Las fotos vuelven a estar como antes.'); } catch (e) { avisar(String(e?.message ?? e)); } finally { ocupada = false; cerrarTaller(); }
  }
  const vistaDe = (id) => conFoto(id, async (m, a, { capa }) => { const l = await (await import('../motor/exportar.js')).aLienzo(m, a, { lado: 1600, capa }); await nativo.guardarVista(id, await l.convertToBlob({ type: 'image/jpeg', quality: 0.9 })); }, { rapido: true });
  const renovar = (id) => { versiones[id] = Date.now(); celdas.get(id)?.remove(); celdas.delete(id); if (puesto.has(id)) ventana(); };
  async function exportarLote() {
    if (ocupada) return avisar('Espera a que termine el trabajo en curso.'); const ids = [...sel], o = opcionesSalida(), F = FORMATOS[o.formato]; let n = 0; const mal = [];
    // Los modelos que usen estas fotos se piden antes: a mitad del lote ya no habría a quién preguntar.
    const piden = new Set(); for (const id of ids) { const a = recetas[id] && almacen.completar(recetas[id]); if (!a) continue; necesita(a).forEach((k) => piden.add(k)); if (a.ruidoIA) piden.add(ES_RAW.test(datos.fotos.find((q) => q.id === id)?.nombre ?? '') ? 'raw' : 'ruido'); }
    if (piden.size && !(await pedir([...piden], 'exportar estas fotos como las revelaste'))) avisar('Sin esos modelos, algunas fotos saldrán algo distintas.');
    try {
      const c = await nativo.elegirCarpetaDestino(); if (!c) return; ocupada = true; await menuSalida.poner();
      for (const id of ids) {
        avisar(`Exportando ${n + 1} de ${ids.length}…`, true); const x = datos.fotos.find((q) => q.id === id);
        try { await conFoto(id, async (m, a, { capa, meta, nombre }) => nativo.guardarEnCarpeta(nombreSalida(nombre, recetas[id] ? peliculaDe(a) : '', meta, n + 1, ids.length), await F.hacer(m, a, await salidaPara(m, a, capa, meta))), { final: true }); } catch (e) { console.error(e); mal.push(x.nombre); }
        n++;
      }
      avisar(mal.length ? `Exportadas ${n - mal.length}. No se pudieron: ${mal.slice(0, 4).join(', ')}${mal.length > 4 ? '…' : ''}` : `${n} ${n === 1 ? 'foto exportada' : 'fotos exportadas'} en ${c}.`);
    } catch (e) { avisar(String(e?.message ?? e)); } finally { ocupada = false; cerrarTaller(); }
  }
  async function copiarOriginales() { try { const c = await nativo.elegirCarpetaDestino(); if (!c) return; avisar('Copiando…', true); const n = await nativo.copiarFotos([...sel].map((id) => [id, ''])); avisar(`${n} ${n === 1 ? 'original copiado' : 'originales copiados'} en ${c}.`); } catch (e) { avisar(String(e?.message ?? e)); } }

  eventos.addEventListener('vista', (e) => renovar(e.detail));
  await recargar();
  return {
    recargar, vistas: () => vistas, medicion: { verGrande, rehacerVistas, igualarLote, deshacerIgualado, elegir, puntuar, aplicarATodas, sel: () => sel, vistas: () => vistas, f, pintar, conFoto },
    mostrar(si) { if (si) pintar(); },
    tecla(e) {
      if (e.key === 'F5') { e.preventDefault(); return recargar(); }
      if (e.ctrlKey && e.key.toLowerCase() === 'a') { e.preventDefault(); sel = new Set(vistas.map((x) => x.id)); return remarcar(); }
      if (e.ctrlKey && e.key.toLowerCase() === 'c' && !copiar.disabled) return copiarReceta(); if (e.ctrlKey && e.key.toLowerCase() === 'v' && copiada && sel.size) return pegarReceta();
      if (e.ctrlKey || e.altKey) return;
      if (/^[0-5]$/.test(e.key) && sel.size) return puntuar([...sel], +e.key); const m = teclaMarca(e.key.toLowerCase()); if (m !== null && sel.size && !e.repeat) return ponerMarca([...sel], m);
      if (e.key === 'Escape') { if (!caja.hidden) caja.hidden = true; else { sel.clear(); remarcar(); } return; }
      if (e.target !== fondo && e.target !== document.body) return;
      const d = { ArrowRight: 1, ArrowLeft: -1, ArrowDown: cols, ArrowUp: -cols }[e.key]; if (d && vistas.length) { e.preventDefault(); const i = foco && puesto.has(foco) ? puesto.get(foco).i + d : 0; elegir(vistas[Math.min(vistas.length - 1, Math.max(0, i))].id, { rango: e.shiftKey }); }
      if (e.key === 'Enter' && foco) revelarFoto(foco); if (e.key === ' ') { e.preventDefault(); verGrande(); }
    },
  };
}
/** Diálogo para elegir fotos de la biblioteca. Lo usan mockups, tablero, calendario y libro. */
export async function elegirFotos({ varias = true, titulo = 'Elegir fotos', referencias = false } = {}) {
  const d = await nativo.listarFotos(), estrellas = await almacen.cargar('estrellas', {}), elegidas = [], refs = referencias ? (await almacen.cargar('referencias', { carpetas: [], lista: [] })).lista.map((r) => ({ id: `r:${r.id}`, nombre: r.nombre, e: r.e })) : []; let de = 'fotos';
  return new Promise((listo) => {
    const dlg = el('dialog', { className: 'dialogo ancho' }), reja = el('div', { className: 'reja-elegir' }), n = el('span', { className: 'nota' }); let min = 0, texto = '';
    const ok = el('button', { type: 'button', className: 'boton principal', textContent: 'Usar', onclick: () => dlg.close('ok') });
    const pone = () => { ok.disabled = !elegidas.length; n.textContent = varias ? `${elegidas.length} elegidas, en este orden` : ''; for (const b of reja.children) { const i = elegidas.indexOf(b.dataset.id); b.setAttribute('aria-pressed', i >= 0); b.dataset.n = varias && i >= 0 ? i + 1 : ''; } };
    let l = [];
    const mas = () => { const k = reja.children.length; if (k >= l.length) return; reja.append(...l.slice(k, k + 180).map(pieza)); pone(); };
    reja.addEventListener('scroll', () => { if (reja.scrollTop + reja.clientHeight > reja.scrollHeight - 900) mas(); }, { passive: true });
    const pinta = () => { l = (de === 'fotos' ? d.fotos : refs).filter((x) => (x.e ?? estrellas[x.id] ?? 0) >= min && x.nombre.toLowerCase().includes(texto)).sort((a, b) => (b.meta?.fecha ?? '').localeCompare(a.meta?.fecha ?? '')); reja.replaceChildren(); reja.scrollTop = 0; mas(); if (!l.length) reja.append(el('p', { className: 'nota', textContent: d.carpetas.length ? 'Ninguna foto con este filtro.' : 'Primero añade una carpeta en Biblioteca.' })); pone(); };
    const pieza = (x) => { const b = el('button', { type: 'button', title: x.nombre, onclick: () => { const i = elegidas.indexOf(x.id); if (i >= 0) elegidas.splice(i, 1); else { if (!varias) elegidas.length = 0; elegidas.push(x.id); } pone(); }, ondblclick: () => { if (!varias) { elegidas.splice(0, 9, x.id); dlg.close('ok'); } } }, mini(el('img', { alt: x.nombre, onerror: (e) => { e.target.remove(); b.classList.add('rota'); } }), nativo.urlFoto(x.id, { v: 1 }))); b.dataset.id = x.id; return b; };
    const o = opciones('', [[0, 'Todas'], [1, '1★+'], [3, '3★+'], [5, '5★']], (v) => { min = v; o.poner(v); pinta(); }); o.poner(0);
    const fuente = opciones('', [['fotos', 'Mis fotos'], ['refs', 'Referencias']], (v) => { de = v; fuente.poner(v); pinta(); }); fuente.poner(de); fuente.caja.hidden = !refs.length;
    const b = el('input', { type: 'search', className: 'campo buscar', placeholder: 'Buscar', oninput: () => { texto = b.value.toLowerCase(); pinta(); } });
    dlg.append(el('header', {}, el('h2', { textContent: titulo }), fuente.caja, o.caja, b), reja, el('footer', {}, n, el('span', { className: 'hueco-flexible' }), el('button', { type: 'button', className: 'boton', textContent: 'Cancelar', onclick: () => dlg.close('') }), ok));
    dlg.addEventListener('close', () => { dlg.remove(); listo(dlg.returnValue === 'ok' ? elegidas.map((id) => [...d.fotos, ...refs].find((x) => x.id === id)) : []); }); dlg.addEventListener('keydown', (e) => e.stopPropagation());
    document.body.append(dlg); dlg.showModal(); pinta();
  });
}
