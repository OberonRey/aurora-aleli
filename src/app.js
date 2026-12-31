// Arranque y paso de una sala a otra. Cada sala se carga la primera vez que se abre.
import * as nativo from './nativo.js';
import * as revelar from './revelar.js';
import { alFallar, vaciar } from './almacen.js';
import { avisar } from './avisos.js';
import { el } from './controles.js';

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
async function ir(id) {
  if (id === 'crear') id = ultimaCrear; if (id === actual) return; const antes = actual, p = pestana(id); actual = id; if (p === 'crear') ultimaCrear = id;
  for (const [l, q] of [[botones, p], [subs, id]]) for (const [k, b] of l) { b.setAttribute('aria-selected', k === q); b.tabIndex = k === q ? 0 : -1; }
  for (const k of secciones) $(`sala-${k}`).hidden = k !== id; $('subsalas').hidden = p !== 'crear'; document.body.classList.toggle('con-subs', p === 'crear');
  $('barra-revelar').hidden = id !== 'revelar'; $('barra-sala').hidden = id === 'revelar'; for (const h of $('barra-sala').children) h.hidden = h.dataset.sala !== id;
  if (antes === 'revelar') revelar.mostrar(false); else listas[antes]?.mostrar?.(false);
  if (id === 'revelar') return revelar.mostrar(true);
  if (!listas[id]) {
    const barra = el('div', { className: 'herramientas' }); barra.dataset.sala = id; $('barra-sala').append(barra);
    try { const m = await import(`./salas/${id}.js`); listas[id] = await m.montar($(`sala-${id}`), barra, acciones); } catch (e) { console.error(e); barra.remove(); $(`sala-${id}`).replaceChildren(); avisar(`No se pudo abrir ${id}. ${e?.message ?? e}`); return; }
  }
  if (actual === id) await listas[id]?.mostrar?.(true);
}

document.addEventListener('keydown', (e) => {
  if (e.altKey && !e.ctrlKey && e.key >= '1' && e.key <= '7') { e.preventDefault(); return ir(SALAS[e.key - 1][0]); }
  if (/^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName) && e.target.type !== 'range' && !(e.ctrlKey && 'oe'.includes(e.key.toLowerCase()))) return;
  if (actual === 'revelar') revelar.tecla(e); else listas[actual]?.tecla?.(e);
});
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

if (new URLSearchParams(location.search).has('medir')) window.__medir = { ...revelar.medicion, acciones, abrir: revelar.abrir, ir, listas, vaciar };
try {
  await revelar.iniciar(); await ir('revelar');
  const f = nativo.esPrograma ? await nativo.fotoInicial() : null; if (f) await revelar.abrir(f);
  document.body.dataset.lista = 'si';
} catch (e) { console.error(e); avisar(`Aurora Aleli no pudo arrancar. ${e?.message ?? e}`, true); }
