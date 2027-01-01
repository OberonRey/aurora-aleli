// Editor de una lámina: encuadrar fotos, mover cortes, escribir y dibujar encima. Lo usan Publicación y Collage.
import { deslizador, el, opciones } from './controles.js';
import { FUENTES } from './capa.js';
import { moverCorte, nodo } from './rejillas.js';
import { TEXTO, cajaDe, claro, pintarLamina } from './lamina.js';
import { yaCargada, yaSilueta } from './fotos.js';
import * as ia from './ia.js';

const TINTAS = ['#ffffff', '#141414', '#e8dcc3', '#d9483b', '#e9b44c', '#5a8f7b', '#4b6cb7'];
const lim = (v, a, b) => Math.min(b, Math.max(a, v));
export const colores = (nombre, lista, elegir) => { const libre = el('input', { type: 'color', title: 'Otro color', oninput: () => elegir(libre.value) }), bs = lista.map((k) => [k, el('button', { type: 'button', title: k, ariaLabel: `${nombre} ${k}`, style: `background:${k}`, onclick: () => elegir(k) })]), c = el('div', { className: 'opciones' }, el('span', { textContent: nombre }), el('div', { className: 'colores' }, ...bs.map((q) => q[1]), libre)); return { caja: c, poner(v) { if (/^#/.test(v)) libre.value = v; bs.forEach(([k, b]) => b.setAttribute('aria-pressed', k === v)); } }; };

/**
 * `que()` da { l: lámina, e: estilo, fotos: tira o null }. `cambia(fin)` avisa de un cambio; con `fin`, el gesto ha terminado.
 * `pideFoto(i)` elige la foto del hueco i. En vídeo, `que()` da además `pinta(c, W, H)`, `ve(texto)` y `base()` (el clip que se encuadra),
 * y `piezas` { mueve, escala } maneja lo que va encima.
 */
export function crearEditor({ que, cambia, pideFoto, avisar, alElegir = () => {}, piezas = null }) {
  const lienzo = el('canvas', { tabIndex: 0, className: 'lamina' }), encima = el('canvas', { className: 'lamina-encima' }), caja = el('div', { className: 'pliego' }, lienzo, encima); lienzo.setAttribute('aria-label', 'Lámina. Arrastra una foto para encuadrarla, rueda para acercar'); encima.setAttribute('aria-hidden', 'true');
  let W = 100, H = 100, sel = null, modo = '', S = { sitios: [], cortes: [] }, pend = 0, g = null, linea = null; const pluma = { c: '#ffffff', g: 7, t: 'pluma' };
  const luego = () => pintar(), trae = { imagen: (id) => yaCargada(id, luego), silueta: (id) => yaSilueta(id, luego) };
  const pintar = () => { pend ||= requestAnimationFrame(() => { pend = 0; ya(); }); };
  function ya() {
    const { l, e, fotos } = que(), d = devicePixelRatio, w = Math.round(W * d), h = Math.round(H * d); for (const c of [lienzo, encima]) if (c.width !== w || c.height !== h) { c.width = w; c.height = h; }
    const c = lienzo.getContext('2d'); c.setTransform(d, 0, 0, d, 0, 0); const Q = que(); S = Q.pinta ? Q.pinta(c, W, H) : pintarLamina(c, l, e, W, H, trae, { guias: true, fotos }); if (Array.isArray(S)) S = { sitios: S, cortes: [] }; sobre();
  }
  const medir = document.createElement('canvas').getContext('2d');
  function sobre() {
    const { l, e } = que(), c = encima.getContext('2d'), d = devicePixelRatio; c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, encima.width, encima.height); c.setTransform(d, 0, 0, d, 0, 0); c.lineWidth = 1.5; const raya = (f) => { c.strokeStyle = 'rgba(0,0,0,.5)'; c.lineWidth = 3; f(); c.stroke(); c.strokeStyle = '#fff'; c.lineWidth = 1.5; f(); c.stroke(); }, bola = (x, y, r = 5.5) => { c.beginPath(); c.arc(x, y, r, 0, 7); c.fillStyle = '#fff'; c.fill(); c.strokeStyle = 'rgba(0,0,0,.55)'; c.lineWidth = 1; c.stroke(); };
    if (sel?.t === 'foto' && S.sitios[sel.i]) { const s = S.sitios[sel.i], [x, y, w, h] = s.r; c.save(); if (s.g) { c.translate(x + w / 2, y + h / 2); c.rotate(s.g); c.translate(-x - w / 2, -y - h / 2); } raya(() => { c.beginPath(); c.rect(x + 1, y + 1, w - 2, h - 2); }); if (S.sitios.length > 1 && !que().fotos && !piezas) { const [a, b] = agarre(s); bola(a, b, 10); c.strokeStyle = '#222'; c.lineWidth = 1.4; c.beginPath(); c.moveTo(a - 5, b); c.lineTo(a + 5, b); c.moveTo(a, b - 5); c.lineTo(a, b + 5); c.stroke(); } c.restore(); }
    if (sel?.t === 'texto' && l.textos[sel.i] && ve(l.textos[sel.i])) { const q = cajaDe(medir, l.textos[sel.i], e, W, H); c.save(); c.translate(q.x, q.y); c.rotate(q.g); raya(() => { c.beginPath(); c.rect(-q.w / 2, -q.h / 2, q.w, q.h); }); bola(q.w / 2, q.h / 2); if (!l.textos[sel.i].linea) bola(0, -q.h / 2 - 18); c.restore(); }
    if (g?.t === 'cambiar' && g.sobre >= 0) { const [x, y, w, h] = S.sitios[g.sobre].r; c.fillStyle = 'rgba(255,255,255,.35)'; c.fillRect(x, y, w, h); }
    if (linea?.length) raya(() => { c.beginPath(); linea.forEach(([x, y]) => c.lineTo(x * W, y * H)); });
  }
  const ve = (t) => que().ve?.(t) ?? true;
  const agarre = (s) => [s.r[0] + 18, s.r[1] + 18];
  const punto = (ev) => { const r = lienzo.getBoundingClientRect(); return [((ev.clientX - r.left) / r.width) * W, ((ev.clientY - r.top) / r.height) * H]; };
  const enCaja = (x, y, q) => { const a = Math.cos(-q.g), b = Math.sin(-q.g), u = (x - q.x) * a - (y - q.y) * b, v = (x - q.x) * b + (y - q.y) * a; return [u, v]; };
  const sitioEn = (x, y) => { for (let i = S.sitios.length - 1; i >= 0; i--) { const s = S.sitios[i], [a, b, w, h] = s.r, [u, v] = enCaja(x, y, { x: a + w / 2, y: b + h / 2, g: s.g ?? 0 }); if (Math.abs(u) <= w / 2 && Math.abs(v) <= h / 2) return i; } return -1; };
  const textoEn = (x, y) => { const { l, e } = que(); for (let i = l.textos.length - 1; i >= 0; i--) { if (!ve(l.textos[i])) continue; const q = cajaDe(medir, l.textos[i], e, W, H), [u, v] = enCaja(x, y, q); if (Math.abs(u) <= q.w / 2 + 3 && Math.abs(v) <= q.h / 2 + 3) return i; } return -1; };
  const corteEn = (x, y) => S.cortes.find(({ r: [a, b, w, h], d }) => { const m = 5; return d === 'h' ? Math.abs(x - a - w / 2) < Math.max(m, w / 2) && y >= b && y <= b + h : Math.abs(y - b - h / 2) < Math.max(m, h / 2) && x >= a && x <= a + w; });
  const fotoDe = (i) => { const { l, fotos } = que(); return fotos || piezas ? S.sitios[i]?.f : l.fotos[i]; };
  function elegir(s) { sel = s; panel(); sobre(); alElegir(s); }

  lienzo.addEventListener('pointerdown', (ev) => {
    if (ev.button) return; const [x, y] = punto(ev), { l, e } = que(); lienzo.setPointerCapture(ev.pointerId); lienzo.focus({ preventScroll: true });
    if (modo === 'dibujar') { l.trazos.push({ ...pluma, p: [[x / W, y / H]] }); g = { t: 'trazo' }; return pintar(); }
    if (modo === 'linea') { linea = [[x / W, y / H]]; g = { t: 'linea' }; return; }
    if (sel?.t === 'texto' && l.textos[sel.i]) {
      const t = l.textos[sel.i], q = cajaDe(medir, t, e, W, H), [u, v] = enCaja(x, y, q); if (Math.hypot(u - q.w / 2, v - q.h / 2) < 12) { g = { t: 'tam', q, tam: t.tam, d: Math.hypot(x - q.x, y - q.y) }; return; } if (!t.linea && Math.hypot(u, v + q.h / 2 + 18) < 12) { g = { t: 'giro', q }; return; }
    }
    const i = textoEn(x, y); if (i >= 0) { elegir({ t: 'texto', i }); const t = l.textos[i]; g = { t: 'texto', x, y, x0: t.x, y0: t.y, linea: t.linea?.map((p) => [...p]) }; return; }
    if (!piezas && sel?.t === 'foto' && S.sitios.length > 1 && !que().fotos && S.sitios[sel.i]) { const [a, b] = agarre(S.sitios[sel.i]); if (Math.hypot(x - a, y - b) < 13) { g = { t: 'cambiar', de: sel.i, sobre: -1 }; return; } }
    const k = corteEn(x, y); if (k) { g = { t: 'corte', k, p0: [...nodo(l.arbol, k.ruta).p], x, y }; return; }
    const j = sitioEn(x, y); if (piezas) { if (j >= 0) { elegir({ t: 'foto', i: j }); g = { t: 'pieza', i: j, x, y, f: { ...S.sitios[j].f } }; } else { elegir(null); const f = que().base?.(); if (f) g = { t: 'base', x, y, f, ox: f.ox ?? 0.5, oy: f.oy ?? 0.5 }; } return; } if (j < 0) return elegir(null); const f = fotoDe(j); elegir({ t: 'foto', i: j }); if (!f) { g = { t: 'pedir', i: j }; return; } g = { t: l.modo === 'mesa' && !que().fotos ? 'colocar' : 'foto', x, y, f, i: j, ox: f.ox ?? 0.5, oy: f.oy ?? 0.5, m: [...(f.m ?? [0, 0])] };
  });
  lienzo.addEventListener('pointermove', (ev) => {
    const [x, y] = punto(ev), { l } = que(); if (!g) { if (!modo) { const k = corteEn(x, y); lienzo.style.cursor = textoEn(x, y) >= 0 ? 'move' : k ? (k.d === 'h' ? 'ew-resize' : 'ns-resize') : fotoDe(sitioEn(x, y)) ? 'grab' : 'pointer'; } return; }
    const t = sel?.t === 'texto' ? l.textos[sel.i] : null;
    if (g.t === 'trazo') { const p = l.trazos.at(-1).p, u = p.at(-1); if (Math.hypot(x / W - u[0], y / H - u[1]) > 0.004) p.push([+(x / W).toFixed(4), +(y / H).toFixed(4)]); }
    if (g.t === 'linea') { const u = linea.at(-1); if (Math.hypot(x / W - u[0], y / H - u[1]) > 0.012) linea.push([+(x / W).toFixed(4), +(y / H).toFixed(4)]); return sobre(); }
    if (g.t === 'texto') { const dx = (x - g.x) / W, dy = (y - g.y) / H; if (g.linea) t.linea = g.linea.map(([a, b]) => [a + dx, b + dy]); else { const iman = (v) => (Math.abs(v - 0.5) < 0.012 ? 0.5 : v); t.x = iman(g.x0 + dx); t.y = iman(g.y0 + dy); } }
    if (g.t === 'tam') t.tam = +lim((g.tam * Math.hypot(x - g.q.x, y - g.q.y)) / g.d, 1.5, 60).toFixed(2);
    if (g.t === 'giro') { let a = (Math.atan2(y - g.q.y, x - g.q.x) * 180) / Math.PI + 90; if (ev.shiftKey) a = Math.round(a / 15) * 15; else if (Math.abs(a - Math.round(a / 90) * 90) < 3) a = Math.round(a / 90) * 90; t.giro = +(((a + 540) % 360) - 180).toFixed(1); }
    if (g.t === 'corte') moverCorte(l.arbol, g.k, g.p0, g.k.d === 'h' ? x - g.x : y - g.y);
    if (g.t === 'cambiar') { const j = sitioEn(x, y); g.sobre = j !== g.de ? j : -1; return sobre(); }
    if (g.t === 'colocar') g.f.m = [+(g.m[0] + (x - g.x) / W).toFixed(4), +(g.m[1] + (y - g.y) / H).toFixed(4)];
    if (g.t === 'pieza') piezas.mueve(g.i, g.f, (x - g.x) / W, (y - g.y) / H);
    if (g.t === 'base') { const m = g.f.medida, k = Math.max(W / m[0], H / m[1]) * (g.f.z ?? 1), sx = m[0] * k - W, sy = m[1] * k - H; if (Math.hypot(x - g.x, y - g.y) < 3 && !g.movido) return; g.f.pon(sx > 0.5 ? lim(g.ox - (x - g.x) / sx, 0, 1) : g.ox, sy > 0.5 ? lim(g.oy - (y - g.y) / sy, 0, 1) : g.oy); }
    if (g.t === 'foto') { const im = trae.imagen(g.f.id), s = S.sitios[g.i]; if (!im || !s) return; const w = s.r[2], h = s.r[3], k = Math.max(w / im.width, h / im.height) * (g.f.z ?? 1), sx = im.width * k - w, sy = im.height * k - h; if (sx > 0.5) g.f.ox = lim(g.ox - (x - g.x) / sx, 0, 1); if (sy > 0.5) g.f.oy = lim(g.oy - (y - g.y) / sy, 0, 1); }
    g.movido = true; pintar(); cambia(false);
  });
  const suelta = () => {
    if (!g) return; const q = g, { l } = que(); g = null;
    if (q.t === 'pedir') return pideFoto(q.i); if (q.t === 'cambiar' && q.sobre >= 0) { const a = l.fotos; while (a.length <= Math.max(q.de, q.sobre)) a.push(null); [a[q.de], a[q.sobre]] = [a[q.sobre], a[q.de]]; sel = { t: 'foto', i: q.sobre }; q.movido = true; }
    if (q.t === 'linea') { const t = l.textos[sel?.i]; if (linea.length > 3 && t) { t.linea = linea; q.movido = true; } else avisar('Dibuja una línea más larga.'); linea = null; ponModo(''); }
    if (q.movido || q.t === 'trazo') { cambia(true); pintar(); panel(); } else sobre();
  };
  lienzo.addEventListener('pointerup', suelta); lienzo.addEventListener('lostpointercapture', suelta);
  let relojRueda; lienzo.addEventListener('wheel', (ev) => { const [x, y] = punto(ev), j = sitioEn(x, y), f = fotoDe(j); if (piezas) { ev.preventDefault(); piezas.escala(j, 2 ** (-ev.deltaY / 600)); pintar(); clearTimeout(relojRueda); relojRueda = setTimeout(() => cambia(true), 300); return; } if (!f || modo) return; ev.preventDefault(); if (sel?.t !== 'foto' || sel.i !== j) elegir({ t: 'foto', i: j }); f.z = +lim((f.z ?? 1) * 2 ** (-ev.deltaY / 600), 1, 6).toFixed(3); pintar(); cambia(false); clearTimeout(relojRueda); relojRueda = setTimeout(() => { cambia(true); panel(); }, 300); }, { passive: false });
  lienzo.addEventListener('dblclick', (ev) => { const [x, y] = punto(ev), i = textoEn(x, y); if (i >= 0) { elegir({ t: 'texto', i }); escribir.focus(); escribir.select(); return; } const j = sitioEn(x, y); if (j >= 0 && !modo && !piezas) pideFoto(j); });

  // ---- Panel ----
  const b = (t, f, x = {}) => el('button', { type: 'button', className: 'boton borde', textContent: t, onclick: f, ...x }), T = () => que().l.textos[sel?.i], fin = () => { cambia(true); pintar(); }, pon = (k, v) => { const t = T(); if (!t) return; t[k] = v; fin(); panel(); };
  const escribir = el('textarea', { className: 'campo', rows: 3, maxLength: 600, oninput: () => { T().t = escribir.value; pintar(); cambia(false); }, onchange: () => cambia(true) }); escribir.setAttribute('aria-label', 'Texto');
  const fuente = el('select', { className: 'campo', onchange: () => pon('fuente', fuente.value) }, new Option('Letra del estilo', ''), ...FUENTES.map((f) => new Option(f, f))); fuente.setAttribute('aria-label', 'Tipografía');
  const peso = opciones('Grosor', [[300, 'Fina'], [400, 'Normal'], [700, 'Gruesa']], (v) => pon('peso', v)), al = opciones('Alineación', [['left', 'Izq.'], ['center', 'Centro'], ['right', 'Der.']], (v) => pon('al', v)), color = colores('Color', TINTAS, (v) => pon('color', v)), fondoT = colores('Fondo del texto', ['#ffffff', '#141414', '#e9b44c'], (v) => pon('fondo', T().fondo === v ? '' : v));
  const D = (id, nombre, min, max, ini, k) => { const c = deslizador({ id: `lam-${id}`, nombre, min, max, inicial: ini, paso: 1 }, (v) => { const t = T(); if (t) { k(t, v); pintar(); cambia(false); } }, () => cambia(true)); return c; }, tam = D('tam', 'Tamaño', 2, 40, 9, (t, v) => { t.tam = v; }), ancho = D('ancho', 'Ancho del texto', 15, 100, 86, (t, v) => { t.ancho = v / 100; }), inter = D('inter', 'Interlineado', 80, 180, 112, (t, v) => { t.inter = v / 100; });
  const casilla = (t, f) => { const i = el('input', { type: 'checkbox', onchange: () => f(i.checked) }); return { caja: el('label', { className: 'casilla' }, i, t), i }; }, detras = casilla('Detrás del sujeto', async (v) => { if (v && !(await ia.estado()).sujeto) { avisar('Para separar al sujeto hacen falta los modelos de IA.'); detras.i.checked = false; return; } if (v) avisar('Separando al sujeto…'); pon('detras', v); });
  const bLinea = b('Seguir una línea', () => { if (T().linea) { pon('linea', null); return; } ponModo(modo === 'linea' ? '' : 'linea'); });
  const cTexto = el('div', { className: 'hueco' }, escribir, fuente, tam.caja, peso.caja, al.caja, color.caja, ancho.caja, inter.caja, fondoT.caja, detras.caja, bLinea, b('Quitar texto', () => quitar()));
  const zoom = deslizador({ id: 'lam-zoom', nombre: 'Acercar', min: 100, max: 400, inicial: 100, paso: 1 }, (v) => { const f = fotoDe(sel?.i); if (f) { f.z = v / 100; pintar(); cambia(false); } }, () => cambia(true)), cFoto = el('div', { className: 'hueco' }, zoom.caja, b('Cambiar foto', () => pideFoto(sel.i)), b('Quitar foto', () => quitar()));
  const colorP = colores('Color', TINTAS, (v) => { pluma.c = v; panel(); }), tipoP = opciones('Trazo', [['pluma', 'Pluma'], ['marcador', 'Marcador']], (v) => { pluma.t = v; panel(); }), gP = deslizador({ id: 'lam-grosor', nombre: 'Grosor', min: 2, max: 40, inicial: 7, paso: 1 }, (v) => { pluma.g = v; }, () => {});
  const cPluma = el('div', { className: 'hueco' }, colorP.caja, tipoP.caja, gP.caja, el('div', { className: 'fila' }, b('Borrar el último', () => { que().l.trazos.pop(); fin(); }), b('Borrar todos', () => { que().l.trazos = []; fin(); })));
  const bTexto = b('Añadir texto', () => anadirTexto()), bDibujar = b('Dibujar', () => ponModo(modo === 'dibujar' ? '' : 'dibujar')), titulo = el('h3'), cuerpo = el('div', { className: 'editor-panel hueco' }, el('div', { className: 'fila par' }, bTexto, bDibujar), titulo, cFoto, cTexto, cPluma);
  function ponModo(m) { modo = m; if (m === 'dibujar') sel = null; lienzo.style.cursor = m ? 'crosshair' : ''; if (m === 'linea') avisar('Dibuja sobre la foto la línea que seguirá el texto.'); panel(); sobre(); }
  function anadirTexto(x = {}) { const { l, e } = que(), usa = S.sitios.length && l.fotos.some(Boolean); if (modo) ponModo(''); l.textos.push({ ...TEXTO, color: que().colorTexto?.() ?? (usa ? '' : claro(e.fondo) ? '#141414' : '#ffffff'), y: 0.5 + ((l.textos.length % 4) - 1) * 0.12, ...que().nuevo?.(), ...x }); elegir({ t: 'texto', i: l.textos.length - 1 }); fin(); escribir.focus(); escribir.select(); }
  function quitar() { const { l, fotos } = que(); if (!sel) return; if (sel.t === 'texto') l.textos.splice(sel.i, 1); else if (piezas) return piezas.quita(sel.i); else { const f = fotoDe(sel.i); if (fotos || !f) return; l.fotos[sel.i] = null; } sel = sel.t === 'texto' ? null : sel; fin(); panel(); }
  function panel() {
    const { l, fotos } = que(); if (sel?.t === 'texto' && !l.textos[sel.i]) sel = null; const t = sel?.t === 'texto' && T(), f = sel?.t === 'foto' && fotoDe(sel.i); cTexto.hidden = !t || modo === 'dibujar'; cFoto.hidden = !f || !!piezas; detras.caja.hidden = !!piezas && !que().conDetras; bDibujar.hidden = !!piezas; cPluma.hidden = modo !== 'dibujar'; bDibujar.setAttribute('aria-pressed', modo === 'dibujar'); titulo.hidden = (!t && !f && !modo) || (!!piezas && !t); titulo.textContent = modo === 'dibujar' ? 'Dibujar' : t ? 'Texto' : f ? 'Foto elegida' : '';
    if (t) { if (document.activeElement !== escribir || escribir.de !== t) escribir.value = t.t; escribir.de = t; fuente.value = t.fuente; tam.poner(t.tam); peso.poner(t.peso); al.poner(t.al); color.poner(t.color || que().e.tinta); fondoT.poner(t.fondo); ancho.poner(t.ancho * 100); inter.poner(t.inter * 100); detras.i.checked = t.detras; bLinea.textContent = t.linea ? 'Dejar de seguir la línea' : modo === 'linea' ? 'Cancelar la línea' : 'Seguir una línea'; ancho.caja.hidden = inter.caja.hidden = fondoT.caja.hidden = !!t.linea; }
    if (f) { zoom.poner((f.z ?? 1) * 100); cFoto.lastChild.hidden = !!fotos; } if (modo === 'dibujar') { colorP.poner(pluma.c); tipoP.poner(pluma.t); gP.poner(pluma.g); }
  }
  panel();
  return {
    caja, cuerpo, pintar, ya, panel, anadirTexto, ponModo, elegir, trae, get sel() { return sel; }, get modo() { return modo; }, sitios: () => S,
    medida(w, h) { W = w; H = h; caja.style.width = `${w}px`; caja.style.height = `${h}px`; pintar(); }, tam: () => [W, H],
    tecla(ev) {
      if (ev.key === 'Escape') { if (modo) ponModo(''); else elegir(null); return true; } if ((ev.key === 'Delete' || ev.key === 'Backspace') && sel) { quitar(); return true; }
      const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[ev.key], t = sel?.t === 'texto' && T(); if (d && t) { ev.preventDefault(); const q = ev.shiftKey ? 0.03 : 0.004; if (t.linea) t.linea = t.linea.map(([x, y]) => [x + d[0] * q, y + d[1] * q]); else { t.x += d[0] * q; t.y += d[1] * q; } fin(); return true; } return false;
    },
  };
}
/** Historial de un documento: guarda copias en texto. */
export function historial(toma, pone) { let ahora = toma(); const atras = [], delante = []; const mueve = (de, a) => { if (!de.length) return false; a.push(ahora); ahora = de.pop(); pone(ahora); return true; }; return { anota() { const t = toma(); if (t === ahora) return; atras.push(ahora); if (atras.length > 80) atras.shift(); delante.length = 0; ahora = t; }, deshacer: () => mueve(atras, delante), rehacer: () => mueve(delante, atras), empieza() { ahora = toma(); atras.length = delante.length = 0; } }; }
