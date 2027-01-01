// Referencias: las imágenes que guardas para inspirarte. Son copias; el archivo de donde salieron no se toca.
import * as nativo from '../nativo.js';
import * as almacen from '../almacen.js';
import { deslizador, el, opciones } from '../controles.js';
import { copiarDe, fotoAbierta } from '../revelar.js';
import { oklab } from '../igualar.js';
import { elegirFotos } from './biblioteca.js';
import { paleta } from './tablero.js';

export const lista = () => almacen.cargar('referencias', { carpetas: [], lista: [] });
const clave = () => [...crypto.getRandomValues(new Uint8Array(8))].map((v) => v.toString(16).padStart(2, '0')).join('');
const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
/** Distancia de una paleta a un color: cuenta el tono más cercano y, algo menos, los demás. */
export function lejania(pal, color) { const o = oklab(...rgb(color)), d = pal.map((c) => { const q = oklab(...rgb(c)); return Math.hypot((q[0] - o[0]) * 0.6, (q[1] - o[1]) * 2, (q[2] - o[2]) * 2); }).sort((a, b) => a - b); return d.length ? d[0] + (d.reduce((s, v) => s + v, 0) / d.length) * 0.25 : 9; }
export const etiquetasDe = (t) => [...new Set(t.split(',').map((x) => x.trim().toLowerCase().slice(0, 30)).filter(Boolean))].slice(0, 12);

export async function montar(raiz, barra, { avisar, ir }) {
  if (!nativo.esPrograma) { raiz.append(el('div', { className: 'vacio' }, el('h2', { textContent: 'Las referencias funcionan en el programa' }), el('p', { textContent: 'Abre Aurora Aleli en Windows para guardarlas.' }))); return {}; }
  const prefs = await almacen.cargar('preferencias', {}), D = await lista(), f = { carpeta: null, min: 0, et: '', color: '', texto: '' }; let sel = new Set(), ancla = null, vistas = [];
  const guarda = () => almacen.guardar('referencias'), b = (t, h, x = {}) => el('button', { type: 'button', className: 'boton', textContent: t, onclick: h, ...x }), una = () => (sel.size === 1 ? D.lista.find((r) => sel.has(r.id)) : null), elegidas = () => D.lista.filter((r) => sel.has(r.id));
  const falla = (e) => { console.error(e); avisar(String(e?.message ?? e)); };

  const fuerza = deslizador({ id: 'aire', nombre: 'Fuerza', min: 20, max: 100, inicial: 60 }, (v) => { prefs.aire = v; }, () => almacen.guardar('preferencias')); fuerza.poner(prefs.aire ?? 60);
  const carpetas = el('div', { className: 'lista' }), ets = el('div', { className: 'etiquetas' }), tEts = el('h3', { textContent: 'Etiquetas' });
  const min = opciones('Estrellas', [[0, 'Todas'], [1, '1+'], [3, '3+'], [5, '5']], (v) => { f.min = v; pinta(); });
  const lateral = el('aside', { className: 'lateral' }, el('h3', { textContent: 'Carpetas' }), carpetas, b('Nueva carpeta', nuevaCarpeta, { className: 'boton borde' }), el('hr'), min.caja, tEts, ets);
  const muro = el('div', { className: 'muro', tabIndex: 0 }), ficha = el('aside', { className: 'lateral derecha compacto' }); muro.setAttribute('role', 'listbox'); muro.setAttribute('aria-multiselectable', 'true'); muro.setAttribute('aria-label', 'Referencias');
  raiz.classList.add('referencias'); raiz.append(lateral, el('div', { className: 'centro' }, muro), ficha);
  const cuenta = el('span', { className: 'nota' }), buscar = el('input', { type: 'search', className: 'campo buscar', placeholder: 'Buscar', oninput: () => { f.texto = buscar.value.toLowerCase(); pinta(); } }), archivos = el('input', { type: 'file', accept: 'image/*', multiple: true, hidden: true, onchange: () => { const l = [...archivos.files]; archivos.value = ''; guardarImagenes(l).catch(falla); } });
  buscar.setAttribute('aria-label', 'Buscar en nombres, notas y etiquetas'); const porColor = b('', () => { f.color = ''; pinta(); }, { className: 'boton por-color', hidden: true, title: 'Dejar de ordenar por color' });
  barra.append(cuenta, porColor, el('span', { className: 'hueco-flexible' }), buscar, b('De mi biblioteca', async () => { try { const l = await elegirFotos({ titulo: 'Guardar como referencia' }); if (l.length) await guardarImagenes(l); } catch (e) { falla(e); } }), b('Añadir imágenes', () => archivos.click(), { className: 'boton principal' }), archivos);

  /** Acepta archivos del navegador, archivos soltados en la ventana y fotos de la biblioteca. */
  async function guardarImagenes(l) {
    const mal = [], nuevas = []; let n = 0;
    for (const x of l) {
      if (l.length > 1) avisar(`Guardando ${++n} de ${l.length}…`, true); const nombre = (x.name ?? x.nombre ?? 'imagen').replace(/\.[^.]+$/, '');
      try {
        let blob = x; if (!(x instanceof Blob)) { const r = await fetch(nativo.urlFoto(x.id, { lado: 1600, v: Date.now() })); if (!r.ok) throw new Error(await r.text()); blob = await r.blob(); }
        const im = await createImageBitmap(blob), k = Math.min(1, 1600 / Math.max(im.width, im.height)), c = new OffscreenCanvas(Math.round(im.width * k), Math.round(im.height * k)), g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.imageSmoothingQuality = 'high'; g.drawImage(im, 0, 0, c.width, c.height);
        const id = clave(); await nativo.guardarReferencia(id, await c.convertToBlob({ type: 'image/jpeg', quality: 0.93 })); const r = { id, nombre: nombre === 'image' ? 'Imagen pegada' : nombre, r: im.width / im.height, pal: paleta(im), c: f.carpeta ?? '', et: f.et ? [f.et] : [], e: 0, nota: '', t: Date.now() }; im.close(); D.lista.unshift(r); nuevas.push(id);
      } catch (e) { console.error(e); mal.push(nombre); }
    }
    guarda(); if (nuevas.length) sel = new Set(nuevas); lado(); pinta(); muro.scrollTop = 0;
    avisar(mal.length ? `No se pudieron leer: ${mal.slice(0, 4).join(', ')}${mal.length > 4 ? '…' : ''}` : nuevas.length === 1 ? 'Referencia guardada.' : `${nuevas.length} referencias guardadas.`); return nuevas;
  }

  function nuevaCarpeta() { let n = 'Carpeta nueva', i = 2; while (D.carpetas.includes(n)) n = `Carpeta nueva ${i++}`; D.carpetas.push(n); f.carpeta = n; guarda(); lado(); pinta(); renombrar(n); }
  function renombrar(n) {
    const q = [...carpetas.querySelectorAll('.fila-lista')].find((x) => x.dataset.c === n); if (!q) return; const i = el('input', { className: 'campo', value: n, maxLength: 40 }); i.setAttribute('aria-label', 'Nombre de la carpeta'); let hecho = false;
    const fin = (si) => { if (hecho) return; hecho = true; const t = i.value.trim(); if (si && t && t !== n) { if (D.carpetas.includes(t)) avisar('Ya hay una carpeta con ese nombre.'); else { D.carpetas[D.carpetas.indexOf(n)] = t; for (const r of D.lista) if (r.c === n) r.c = t; if (f.carpeta === n) f.carpeta = t; guarda(); } } lado(); pinta(); };
    i.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Enter') fin(true); if (e.key === 'Escape') fin(false); }); i.onblur = () => fin(true); q.replaceWith(i); i.focus(); i.select();
  }
  function lado() {
    const fila = (c, t, k) => { const q = el('button', { type: 'button', className: 'fila-lista', onclick: () => { f.carpeta = c; lado(); pinta(); }, ondblclick: () => c && renombrar(c), title: c ? 'Doble clic para cambiar el nombre' : '' }, el('span', { textContent: t }), el('small', { textContent: k })); q.dataset.c = c ?? ''; q.setAttribute('aria-pressed', f.carpeta === c); return q; };
    carpetas.replaceChildren(fila(null, 'Todas', D.lista.length), ...D.carpetas.map((c) => el('div', { className: 'con-quitar' }, fila(c, c, D.lista.filter((r) => r.c === c).length), b('×', () => { D.carpetas = D.carpetas.filter((x) => x !== c); for (const r of D.lista) if (r.c === c) r.c = ''; if (f.carpeta === c) f.carpeta = null; guarda(); lado(); pinta(); }, { className: 'quitar', title: 'Quitar la carpeta. Sus referencias se conservan', ariaLabel: `Quitar la carpeta ${c}` }))));
    const k = new Map(); for (const r of D.lista) for (const t of r.et) k.set(t, (k.get(t) ?? 0) + 1); if (f.et && !k.has(f.et)) f.et = '';
    tEts.hidden = !k.size; ets.replaceChildren(...[...k].sort((x, y) => y[1] - x[1]).slice(0, 30).map(([t]) => { const q = b(t, () => { f.et = f.et === t ? '' : t; lado(); pinta(); }, { className: 'opcion' }); q.setAttribute('aria-pressed', f.et === t); return q; }));
  }
  function pinta() {
    min.poner(f.min); vistas = D.lista.filter((r) => (f.carpeta === null || r.c === f.carpeta) && r.e >= f.min && (!f.et || r.et.includes(f.et)) && `${r.nombre} ${r.nota} ${r.et.join(' ')}`.toLowerCase().includes(f.texto)); if (f.color) vistas.sort((x, y) => lejania(x.pal, f.color) - lejania(y.pal, f.color));
    cuenta.textContent = D.lista.length ? `${vistas.length} ${vistas.length === 1 ? 'referencia' : 'referencias'}` : ''; porColor.hidden = !f.color; porColor.replaceChildren(el('i', { style: `background:${f.color}` }), 'Por color ×');
    muro.replaceChildren(...vistas.map((r) => { const q = el('div', { className: 'ref', title: r.nombre, style: `flex:${r.r} 1 ${r.r * 190}px;max-width:${r.r * 300}px;aspect-ratio:${r.r}` }, el('img', { loading: 'lazy', alt: r.nombre, draggable: false, src: nativo.urlFoto(`r:${r.id}`, { lado: r.r > 1.6 || devicePixelRatio > 1.2 ? 1600 : 400 }) }), r.e ? el('small', { textContent: '★'.repeat(r.e) }) : null); q.dataset.id = r.id; q.setAttribute('role', 'option'); return q; }), el('span', { className: 'fin-muro' }));
    if (!vistas.length) muro.replaceChildren(el('div', { className: 'vacio' }, el('h2', { textContent: D.lista.length ? 'Nada con estos filtros' : 'Guarda aquí lo que te inspira' }), el('p', { textContent: D.lista.length ? 'Prueba con otra carpeta, etiqueta o palabra.' : 'Suelta imágenes en la ventana, pégalas con Ctrl+V o tráelas de tu biblioteca.' })));
    marca();
  }
  function marca() { for (const n of muro.querySelectorAll('.ref')) n.setAttribute('aria-selected', sel.has(n.dataset.id)); detalle(); }
  /** Sin nada elegido, el panel resume los colores de lo que se ve. Un color ordena las imágenes por parecido. */
  function resumen() {
    if (!vistas.length) return ficha.replaceChildren(el('p', { className: 'nota', textContent: D.lista.length ? '' : 'Aquí verás los colores de tus imágenes y podrás copiar su aire a una foto.' }));
    const todos = vistas.slice(0, 120).flatMap((r) => r.pal), tonos = []; for (const c of todos) if (tonos.length < 12 && tonos.every((t) => lejania([t], c) > 0.12)) tonos.push(c); if (!tonos.length) tonos.push(...todos.slice(0, 5));
    ficha.replaceChildren(el('h3', { textContent: 'Colores de estas imágenes' }), el('div', { className: 'colores muestras' }, ...tonos.map((c) => { const q = b('', () => { f.color = f.color === c ? '' : c; pinta(); }, { className: '', style: `background:${c}`, title: `Ordenar por parecido a ${c}` }); q.setAttribute('aria-label', q.title); q.setAttribute('aria-pressed', f.color === c); return q; })), el('p', { className: 'nota', textContent: 'Pulsa un color para ver primero las que más se le parecen. Elige una imagen para copiar su aire a tu foto.' }));
  }
  function detalle() {
    const l = elegidas(), r = una(); if (!l.length) return resumen();
    const est = el('div', { className: 'estrellas grandes' }, ...[1, 2, 3, 4, 5].map((k) => { const q = b('★', () => puntua(l.every((x) => x.e === k) ? 0 : k), { className: l.every((x) => x.e >= k) ? 'on' : '', title: `${k} ${k === 1 ? 'estrella' : 'estrellas'}` }); return q; }));
    const car = el('select', { className: 'campo', onchange: () => { for (const x of l) x.c = car.value; guarda(); lado(); pinta(); } }, new Option('Sin carpeta', ''), ...D.carpetas.map((c) => new Option(c, c))); car.value = l.every((x) => x.c === l[0].c) ? l[0].c : ''; car.setAttribute('aria-label', 'Carpeta');
    const et = el('input', { className: 'campo', value: r ? r.et.join(', ') : '', placeholder: r ? 'retrato, luz dura, verde…' : 'Añadir a todas', onchange: () => { const t = etiquetasDe(et.value); for (const x of l) x.et = r ? t : [...new Set([...x.et, ...t])]; guarda(); lado(); pinta(); } });
    const usar = b('Copiar su aire a la foto abierta', () => usa(r).catch(falla), { className: 'boton principal', disabled: !r || !fotoAbierta(), title: 'Lleva los tonos y el color de esta imagen a tu foto. Se puede deshacer' });
    const borrar = b(l.length > 1 ? `Eliminar ${l.length} referencias` : 'Eliminar referencia', () => { if (!borrar.dataset.si) { borrar.dataset.si = 1; borrar.textContent = '¿Seguro? Pulsa otra vez'; return; } elimina(); }, { className: 'boton borde' });
    ficha.replaceChildren(...[
      r ? el('img', { className: 'previa', alt: r.nombre, src: nativo.urlFoto(`r:${r.id}`, { lado: 1600 }) }) : el('h3', { textContent: `${l.length} elegidas` }),
      r && el('div', { className: 'franja' }, ...r.pal.map((c) => b('', () => { f.color = c; pinta(); muro.scrollTop = 0; }, { className: '', style: `background:${c}`, title: `${c}. Ordenar por este color`, ariaLabel: `Ordenar por ${c}` }))),
      usar, r && fuerza.caja, r && !fotoAbierta() && el('p', { className: 'nota', textContent: 'Abre una foto en Revelar para copiarle el aire.' }), el('hr'), est,
      r && el('label', { className: 'etiqueta' }, 'Nombre', campo(r, 'nombre', 80)), el('label', { className: 'etiqueta' }, 'Carpeta', car), el('label', { className: 'etiqueta' }, 'Etiquetas, separadas por comas', et), r && el('label', { className: 'etiqueta' }, 'Notas', campo(r, 'nota', 500, 3)), borrar,
    ].filter(Boolean));
  }
  const campo = (r, k, max, filas) => { const q = el(filas ? 'textarea' : 'input', { className: 'campo', value: r[k], maxLength: max, oninput: () => { r[k] = q.value; guarda(); } }); if (filas) q.rows = filas; return q; };
  function puntua(k) { for (const x of elegidas()) x.e = k; guarda(); pinta(); }
  async function usa(r) { await ir('revelar'); await copiarDe(`r:${r.id}`); avisar('Aire copiado. Se deshace con Ctrl+Z.'); }
  async function elimina() { const ids = [...sel]; D.lista = D.lista.filter((r) => !sel.has(r.id)); sel.clear(); guarda(); lado(); pinta(); for (const id of ids) await nativo.guardarReferencia(id, null).catch(falla); avisar(ids.length === 1 ? 'Referencia eliminada.' : `${ids.length} referencias eliminadas.`); }

  function elige(id, e = {}) {
    const i = vistas.findIndex((r) => r.id === id), a = vistas.findIndex((r) => r.id === ancla); if (e.shiftKey && a >= 0) sel = new Set(vistas.slice(Math.min(a, i), Math.max(a, i) + 1).map((r) => r.id)); else if (e.ctrlKey) { if (sel.has(id)) sel.delete(id); else sel.add(id); ancla = id; } else { sel = new Set([id]); ancla = id; } marca();
  }
  muro.addEventListener('pointerdown', (e) => { if (e.button) return; const n = e.target.closest('.ref'); if (n) elige(n.dataset.id, e); else if (e.offsetX < muro.clientWidth) { sel.clear(); marca(); } });
  muro.addEventListener('dblclick', (e) => { const n = e.target.closest('.ref'); if (n) grande(n.dataset.id); });
  function grande(id) { const d = el('dialog', { className: 'dialogo vista-grande', onclick: () => d.close() }, el('img', { alt: '', src: nativo.urlFoto(`r:${id}`, { lado: 1600 }) })); d.addEventListener('close', () => d.remove()); document.body.append(d); d.showModal(); }
  lado(); pinta();
  return {
    medicion: { D, f, guardarImagenes, elige, pinta, usa, una, elimina, lado }, recibir: (l) => guardarImagenes(l).catch(falla), pegar: (l) => guardarImagenes(l).catch(falla), mostrar(si) { if (si) detalle(); },
    tecla(e) {
      const k = e.key; if (e.ctrlKey && k.toLowerCase() === 'a') { e.preventDefault(); sel = new Set(vistas.map((r) => r.id)); return marca(); } if (e.ctrlKey || e.altKey) return;
      if (/^[0-5]$/.test(k) && sel.size) return puntua(+k); if (k === 'Escape') { sel.clear(); return marca(); } if (k === 'Enter' && una()) return grande(una().id);
      const d = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[k]; if (d && vistas.length && (e.target === muro || e.target === document.body)) { e.preventDefault(); const i = vistas.findIndex((r) => r.id === ancla); elige(vistas[Math.min(vistas.length - 1, Math.max(0, i + d))].id); muro.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: 'nearest' }); }
    },
  };
}
