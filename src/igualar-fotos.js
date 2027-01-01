// Igualar la luz y el color de una sesión: mide cada foto ya revelada y ajusta exposición, temperatura y tinte.
import { acercar, comun, medir } from './igualar.js';
import { deslizador, el, opciones } from './controles.js';
import { conFoto } from './taller.js';
import * as nativo from './nativo.js';

const LADO = 200, SIN = { grano: 0, marco: '', efecto: '', optica: '', vidrio: '', arcoiris: 0, chispas: 0, estrella: 0, niebla: 0, fuga: 0, movimiento: 0, resplandor: 0, recorte: null };
/** Momentos de una sesión: se corta donde pasan más de `min` minutos sin fotos. */
export function momentos(fotos, min = 20) {
  const l = [...fotos].sort((a, b) => (a.meta?.fecha ?? '').localeCompare(b.meta?.fecha ?? '')), g = [];
  for (const f of l) { const t = f.meta?.fecha ? new Date(f.meta.fecha).getTime() : NaN, u = g.at(-1); if (u && !(Math.abs(t - u.t) > min * 60000) && Number.isNaN(t) === Number.isNaN(u.t)) { u.ids.push(f.id); u.t = t; } else g.push({ t, ids: [f.id] }); }
  return g.map((q) => q.ids);
}
async function analizar(id) {
  return conFoto(id, async (motor, a, { mascaras }) => {
    let caras = a.caras; if (!caras && nativo.esPrograma) caras = await mascaras.detectar(a.giro, nativo.buscarCaras).catch(() => []);
    // Las caras van en coordenadas del archivo girado: se mide con esa vista, sin recorte ni enderezado.
    const base = { ...SIN, angulo: 0, perspV: 0, perspH: 0, aspecto: 0, voltear: false, giro: a.giro }, c = (caras ?? []).filter((q) => q[4] === a.giro).map((q) => q.slice(0, 4)), rev = (x) => medir(motor.miniatura({ ...x, ...base }, LADO), c);
    return { a, m: rev(a), rev };
  }, { rapido: true });
}
/** Devuelve [[id, ajustes]] con los cambios. `avance(texto)` informa y `sigue()` permite parar. */
export async function igualar(fotos, { referencia, luz = true, color = true, fuerza = 100, porMomentos = true, avance = () => {}, sigue = () => true }) {
  const med = {}; let n = 0; for (const f of fotos) { if (!sigue()) return null; avance(`Midiendo ${++n} de ${fotos.length}`, n / fotos.length / 2); med[f.id] = (await analizar(f.id)).m; }
  const metas = {}; if (referencia) for (const f of fotos) metas[f.id] = med[referencia]; else for (const g of porMomentos ? momentos(fotos) : [fotos.map((f) => f.id)]) { const c = comun(g.map((id) => med[id])); for (const id of g) metas[id] = g.length > 1 ? c : null; }
  const sale = []; n = 0;
  for (const f of fotos) {
    if (!sigue()) return null; avance(`Igualando ${++n} de ${fotos.length}`, 0.5 + n / fotos.length / 2); const q = metas[f.id]; if (!q || f.id === referencia) continue;
    const { a, rev } = await analizar(f.id), r = acercar(a, q, rev, { color }), k = fuerza / 100, mez = (c, d) => +(a[c] + (r[c] - a[c]) * k).toFixed(d);
    const c = { ...(luz ? { exposicion: mez('exposicion', 2) } : {}), ...(color ? { temperatura: mez('temperatura', 0), tinte: mez('tinte', 0) } : {}) }; if (Object.entries(c).some(([x, v]) => v !== a[x])) sale.push([f.id, { ...a, ...c }]);
  }
  return sale;
}
export function dialogoIgualar(fotos) {
  return new Promise((listo) => {
    const o = { modo: 'comun', referencia: fotos.at(-1).id, luz: true, color: true, fuerza: 100, porMomentos: true }; let trabajando = false, parar = false, r = null;
    const d = el('dialog', { className: 'dialogo' }), casilla = (k, t) => { const q = el('input', { type: 'checkbox', checked: o[k], onchange: () => { o[k] = q.checked; } }); return el('label', { className: 'casilla' }, q, t); };
    const reja = el('div', { className: 'reja-ref' }, ...fotos.map((f) => { const b = el('button', { type: 'button', title: f.nombre, onclick: () => { o.referencia = f.id; pone(); } }, el('img', { alt: f.nombre, src: nativo.urlFoto(f.id, { v: Date.now() }) })); b.dataset.id = f.id; return b; }));
    const modo = opciones('Objetivo', [['comun', 'Un punto común'], ['ref', 'Como una foto']], (v) => { o.modo = v; pone(); }), nota = el('p', { className: 'nota' }), mom = casilla('porMomentos', 'Separar por momentos (20 min sin fotos)'), fuerza = deslizador({ id: 'igualar-fuerza', nombre: 'Fuerza', min: 10, max: 100, inicial: 100 }, (v) => { o.fuerza = v; }, () => {}); fuerza.poner(100);
    const barra = el('progress', { max: 1, value: 0, hidden: true }), ir = el('button', { type: 'button', className: 'boton principal', textContent: 'Igualar', onclick: async () => {
      trabajando = true; ir.disabled = true; barra.hidden = false; try { r = await igualar(fotos, { ...o, referencia: o.modo === 'ref' ? o.referencia : null, sigue: () => !parar, avance: (t, v) => { nota.textContent = t; barra.value = v; } }); d.close(); } catch (e) { console.error(e); nota.textContent = `No se pudo: ${e?.message ?? e}`; ir.disabled = false; } trabajando = false; } });
    function pone() { modo.poner(o.modo); reja.hidden = o.modo !== 'ref'; mom.hidden = o.modo === 'ref'; if (!trabajando) nota.textContent = o.modo === 'ref' ? 'Las demás se acercan a la foto que elijas.' : 'Cada foto se acerca al centro de su grupo. Si hay caras, mandan las caras.'; for (const b of reja.children) b.setAttribute('aria-pressed', b.dataset.id === o.referencia); }
    d.append(el('div', { className: 'hueco relleno' }, el('h2', { textContent: `Igualar ${fotos.length} fotos` }), modo.caja, reja, nota, barra, casilla('luz', 'Igualar la luz'), casilla('color', 'Igualar el color'), mom, fuerza.caja, el('div', { className: 'fila' }, ir, el('button', { type: 'button', className: 'boton', textContent: 'Cancelar', onclick: () => { parar = true; if (!trabajando) d.close(); } }))));
    d.addEventListener('cancel', (e) => { if (trabajando) { e.preventDefault(); parar = true; } }); d.addEventListener('keydown', (e) => e.stopPropagation()); d.addEventListener('close', () => { d.remove(); listo(r); }); document.body.append(d); d.showModal(); pone();
  });
}
