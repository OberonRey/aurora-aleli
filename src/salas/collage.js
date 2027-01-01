// Collage: varias fotos en una página, en rejilla, enteras, como hoja de contactos o como copias sobre la mesa.
import * as nativo from '../nativo.js';
import * as almacen from '../almacen.js';
import { deslizador, el, opciones } from '../controles.js';
import { FUENTES } from '../capa.js';
import { colores, crearEditor, historial } from '../editor-lamina.js';
import { ESTILO, acomodar, nuevaLamina, pintarLamina } from '../lamina.js';
import { altoLibre, cajas, contar, repartos } from '../rejillas.js';
import { grande, imagen, renovar, silueta } from '../fotos.js';
import { cerrarTaller } from '../taller.js';
import { elegirFotos } from './biblioteca.js';

const PAPELES = [['1', 'Cuadrado', 1], ['0.8', '4:5', 0.8], ['1.5', '3:2', 1.5], ['0.6667', '2:3', 0.6667], ['1.7778', '16:9', 1.7778], ['0.7071', 'A4 vertical', 0.7071], ['1.4142', 'A4 apaisado', 1.4142], ['0.75', '30 × 40 cm', 0.75], ['libre', 'Alto según las fotos', 0]];
export const FONDOS = ['#ffffff', '#f3efe7', '#d8d2c6', '#8d9a8c', '#2b2d30', '#0d0d0d', '#b5533c'];
/** Dibuja en pequeño cómo queda un reparto. */
export const dibujoReparto = (a, prop, lado = 46) => { const w = prop >= 1 ? lado : lado * prop, h = prop >= 1 ? lado / prop : lado, c = el('canvas', { width: w * 2, height: h * 2, style: `width:${w}px;height:${h}px` }), g = c.getContext('2d'); g.fillStyle = '#b9b9b9'; for (const [x, y, q, z] of cajas(a, [0, 0, w * 2, h * 2], 4).fotos) g.fillRect(x, y, q, z); return c; };

export async function montar(raiz, barra, { avisar }) {
  const D = await almacen.cargar('collages', { l: nuevaLamina(1), e: { ...ESTILO, margen: 4, hueco: 1.6 }, papel: '1' }); D.l = { ...nuevaLamina(1), ...D.l }; D.e = { ...ESTILO, ...D.e };
  const falla = (e) => { console.error(e); avisar(String(e?.message ?? e)); }, b = (t, f, x = {}) => el('button', { type: 'button', className: 'boton', textContent: t, onclick: f, ...x });
  const h = historial(() => JSON.stringify(D), (t) => { Object.assign(D, JSON.parse(t)); almacen.guardar('collages'); todo(); }), guarda = (fin = true) => { almacen.guardar('collages'); if (fin) h.anota(); };
  const ed = crearEditor({ que: () => ({ l: D.l, e: D.e }), cambia: (fin) => { guarda(fin); if (fin) lado(); }, avisar, pideFoto: (i) => pide(i).catch(falla) });
  const centro = el('div', { className: 'centro lienzo-escena' }, ed.caja), panel = el('aside', { className: 'lateral derecha compacto' }); raiz.classList.add('con-panel'); raiz.append(el('div', { className: 'centro' }, centro), panel);
  let listoQuitar = 0; const nota = el('span', { className: 'nota' }), bVacia = b('Empezar de nuevo', () => { if (Date.now() - listoQuitar > 5000 && D.l.fotos.length) { listoQuitar = Date.now(); return avisar('Esto quita las fotos y los textos. Pulsa otra vez para seguir.'); } listoQuitar = 0; D.l = nuevaLamina(D.l.prop); ed.elegir(null); guarda(); todo(); });
  const formato = el('select', { className: 'campo' }, new Option('JPG, 4000 px', 'jpg-4000'), new Option('JPG, 7000 px', 'jpg-7000'), new Option('PNG, 4000 px', 'png-4000')); formato.setAttribute('aria-label', 'Formato y tamaño');
  barra.append(b('Elegir fotos', () => elegir().catch(falla), { disabled: !nativo.esPrograma }), bVacia, nota, el('span', { className: 'hueco-flexible' }), formato, b('Guardar imagen', () => exportar().catch(falla), { className: 'boton principal' }));

  async function elegir() { const l = await elegirFotos({ titulo: 'Fotos del collage, en orden', referencias: true }); if (!l.length) return; if (l.length > 36) avisar('Un collage admite hasta 36 fotos: se usan las primeras.'); D.l.fotos = l.slice(0, 36).map((x) => ({ id: x.id })); acomodar(D.l, contar); await Promise.all(D.l.fotos.map((f) => imagen(f.id).catch(() => null))); ed.elegir(null); guarda(); todo(); }
  async function pide(i) { const [x] = await elegirFotos({ varias: false, titulo: 'Elige una foto', referencias: true }); if (!x) return; while (D.l.fotos.length <= i) D.l.fotos.push(null); D.l.fotos[i] = { id: x.id }; await imagen(x.id).catch(() => null); guarda(); todo(); }
  const props = () => D.l.fotos.filter(Boolean).map((f) => { const im = ed.trae.imagen(f.id); return im ? im.width / im.height : 1.5; });
  const prop = () => { if (D.papel !== 'libre') return D.l.prop; const r = props(); if (!r.length) return 1; const m = D.e.margen / 100, W = 1000, a = altoLibre(r, W * (1 - 2 * m), (D.e.hueco / 100) * W, r.length > 6 ? 260 : 380); return W / (a + 2 * m * W); };
  const encaja = () => { const p = prop(), W = centro.clientWidth - 56, H = centro.clientHeight - 56; if (W <= 0) return; D.l.prop = p; const w = Math.min(W, H * p); ed.medida(w, w / p); };

  const modo = opciones('Reparto', [['rejilla', 'Rejilla'], ['enteras', 'Enteras'], ['contacto', 'Contactos'], ['mesa', 'Sueltas']], (v) => { D.l.modo = v; if (v !== 'enteras' && D.papel === 'libre') D.papel = '1', D.l.prop = 1; if (v === 'contacto' && D.e.fondo === '#ffffff') D.e.fondo = '#0d0d0d'; guarda(); todo(); }), notaModo = el('p', { className: 'nota' });
  const papel = el('select', { className: 'campo', onchange: () => { D.papel = papel.value; const p = PAPELES.find((q) => q[0] === papel.value); if (p[2]) D.l.prop = p[2]; else D.l.modo = 'enteras'; guarda(); todo(); } }, ...PAPELES.map(([k, t]) => new Option(t, k))); papel.setAttribute('aria-label', 'Papel');
  const dibujos = el('div', { className: 'repartos' }), otra = b('Probar otra colocación', () => { D.l.semilla = (D.l.semilla % 997) + 1; for (const f of D.l.fotos) if (f) delete f.m; guarda(); ed.pintar(); }, { className: 'boton borde' });
  const de = (k, n, max) => { const c = deslizador({ id: `co-${k}`, nombre: n, min: 0, max, inicial: ESTILO[k], paso: 0.2 }, (v) => { D.e[k] = v; guarda(false); encaja(); }, () => guarda()); return c; }, margen = de('margen', 'Margen', 16), hueco = de('hueco', 'Separación', 8), radio = de('radio', 'Esquinas', 12), fondo = colores('Fondo', FONDOS, (v) => { D.e.fondo = v; guarda(); lado(); ed.pintar(); });
  const fuente = el('select', { className: 'campo', onchange: () => { D.e.fuente = fuente.value; guarda(); ed.pintar(); } }, ...FUENTES.map((f) => new Option(f, f))); fuente.setAttribute('aria-label', 'Letra del estilo');
  panel.append(modo.caja, notaModo, dibujos, otra, el('div', { className: 'opciones' }, el('span', { textContent: 'Papel' }), papel), margen.caja, hueco.caja, radio.caja, fondo.caja, el('hr'), ed.cuerpo);
  let clave = ''; function lado() {
    const l = D.l, n = Math.max(1, l.fotos.length); modo.poner(l.modo); papel.value = D.papel; margen.poner(D.e.margen); hueco.poner(D.e.hueco); radio.poner(D.e.radio); fondo.poner(D.e.fondo); dibujos.hidden = l.modo !== 'rejilla'; otra.hidden = l.modo !== 'mesa'; radio.caja.hidden = ['contacto', 'mesa'].includes(l.modo); hueco.caja.hidden = ['contacto', 'mesa'].includes(l.modo);
    notaModo.textContent = { rejilla: 'Arrastra la línea entre dos fotos para cambiar su tamaño.', enteras: 'Las fotos se ven completas, sin recortar.', contacto: 'Como una hoja de contactos de 35 mm.', mesa: 'Arrastra cada copia para colocarla.' }[l.modo]; const k = `${n}-${l.prop}-${JSON.stringify(l.arbol && l.arbol.d)}${contar(l.arbol)}`;
    if (k !== clave) { clave = k; dibujos.replaceChildren(...repartos(n).map((a) => { const q = el('button', { type: 'button', title: 'Usar este reparto', onclick: () => { D.l.arbol = structuredClone(a); guarda(); ed.pintar(); } }, dibujoReparto(a, l.prop)); return q; })); } nota.textContent = l.fotos.length ? '' : 'Elige varias fotos para empezar.'; ed.panel();
  }
  function todo() { encaja(); lado(); ed.pintar(); }
  async function exportar() {
    const [ext, lado] = formato.value.split('-'), P = D.l.prop, W = Math.round(P >= 1 ? +lado : lado * P), H = Math.round(W / P);
    const ok = await nativo.guardarComo(`Collage.${ext}`, async () => {
      avisar('Preparando el collage…', true); const S = ed.sitios().sitios, [w] = ed.tam(), im = {}, si = {}; for (const [i, f] of D.l.fotos.entries()) if (f && S[i]) { const o = await imagen(f.id), k = Math.max((S[i].r[2] * W) / w / o.width, (S[i].r[3] * W) / w / o.height) * (f.z ?? 1), q = Math.max(o.width, o.height) * k; im[f.id] = await grande(f.id, Math.min(8000, Math.ceil(Math.max(q, im[f.id] ? Math.max(im[f.id].width, im[f.id].height) : 0)))); if (D.l.textos.some((t) => t.detras)) si[f.id] = await silueta(f.id); }
      const c = new OffscreenCanvas(W, H); pintarLamina(c.getContext('2d', { alpha: false }), D.l, D.e, W, H, { imagen: (id) => im[id], silueta: (id) => si[id] }); return c.convertToBlob(ext === 'png' ? { type: 'image/png' } : { type: 'image/jpeg', quality: 0.95 });
    }); cerrarTaller(); if (ok) avisar('Collage guardado.'); else avisar('');
  }
  new ResizeObserver(encaja).observe(centro); todo(); Promise.all(D.l.fotos.filter(Boolean).map((f) => imagen(f.id).catch(() => null))).then(todo);
  return { medicion: { D, ed, todo, exportar, guarda, acomodar: () => acomodar(D.l, contar) }, mostrar(si) { if (si) { renovar(); todo(); } }, tecla(e) { const k = e.key.toLowerCase(); if (e.ctrlKey && k === 'z') { e.preventDefault(); return e.shiftKey ? h.rehacer() : h.deshacer(); } if (e.ctrlKey && k === 'y') { e.preventDefault(); return h.rehacer(); } if (!e.ctrlKey) ed.tecla(e); } };
}
