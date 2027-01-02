// Sala de revelado: la foto, su panel y las herramientas que se usan encima de ella.
import { colocar, vieneDeLaDerecha } from './luces.js';
import { Motor, AJUSTES, EFECTOS, cargarPeliculas, filtroDe, preparada } from './motor/motor.js';
import { PELICULAS, porId } from './motor/peliculas.js';
import { codificar, decodificar, aEscena, deCamara, revelar, revelarDatos } from './motor/curva.js';
import { aFuente, ajustarRecorte, cabe, encuadre, lente, orientada, recorteDe } from './motor/geometria.js';
import { MARCOS } from './motor/marco.js';
import { dibujarMarco } from './marcos.js';
import { DESTINOS, FORMATOS, aLienzo, nitidezFinal } from './motor/exportar.js';
import { crearControles, deslizador, el, icono, opciones } from './controles.js';
import { MEDIDORES, editorCurvas, editorMezcla, editorPrimarios, editorRuedas, medidor } from './laboratorio.js';
import { Mascaras } from './mascaras.js';
import { FUENTES, PAREJAS, analizar, cajaTexto, capaDe, colocarSellos, dibujarCapa, hayCapa } from './capa.js';
import { ES_RAW, ES_TIFF, leerFoto } from './entrada.js';
import * as almacen from './almacen.js';
import * as nativo from './nativo.js';
import { imagenDePrueba } from './prueba.js';
import { avisar } from './avisos.js';
import { xmpDerecho } from './motor/exif.js';
import { asasDe, huecosEfectos, pintarAsas } from './efectos.js';
import { aspecto, anadir as anadirPreajuste, borrar as borrarPreajuste, guardarLut, leerCube, leerXmp, listar as listarPreajustes, tenerLut, vestir } from './preajustes.js';
import * as ia from './ia.js';
import * as modelosIa from './modelos.js';
import { autoRevelar, copiarAire, grises, mediaDe, neutralizar, oklab } from './igualar.js';
import { asasZona, panelZonas } from './zonas.js';
import { conRegla, enderezar } from './enderezar.js';
import { MARCA, SITIOS, conMarca, pintarMarca, prepararMarca } from './marca-agua.js';
import { PERFILES } from './motor/perfiles.js';
import { CLAVES, PATRON, nombrar } from './nombres.js';
import { elegida, elegir as elegirCapa, inicio, peliculaDe } from './motor/capas.js';
import { panelCapas } from './panel-capas.js';
import { crearHistorial } from './historial.js';

/** Deshacer de cada foto mientras la app está abierta: volver a una foto no lo borra. */
const historias = new Map(), FOTOS_CON_HISTORIA = 24;

const $ = (id) => document.getElementById(id);
const lienzo = $('lienzo'), sobre = $('sobre'), mesa = $('mesa'), corte = $('corte');
const LADO_VISTA = 1600;

let ajustes = { ...AJUSTES }, historia = [ajustes], punto = 0;
let archivo = null, nombre = '', meta = {}, perfil = null, medir = null;
let exportando = false, visible = true;
const motor = new Motor(lienzo), mascaras = new Mascaras(motor);
export const eventos = new EventTarget();
export const fotoAbierta = () => archivo;

// ---- Pestañas ----
let sub = 'lente';
const TABS = [
  ['pelicula', 'Película', 'M4 4h12v12H4zM4 7h12M4 13h12M7 4v3M10 4v3M13 4v3M7 13v3M10 13v3M13 13v3'],
  ['luz', 'Luz', 'M10 6.500a3.500 3.500 0 1 0 0 7 3.500 3.500 0 0 0 0-7M10 1.800v1.700M10 16.500v1.700M18.200 10h-1.700M3.500 10H1.800M15.800 4.200l-1.200 1.200M5.400 14.600l-1.200 1.200M15.800 15.800l-1.200-1.200M5.400 5.400 4.200 4.200'],
  ['color', 'Color', 'M10 2.500S4.800 8.300 4.800 12.200a5.200 5.200 0 0 0 10.400 0C15.200 8.300 10 2.500 10 2.500M7.400 12.600a2.600 2.600 0 0 0 2.400 2.400'],
  ['zonas', 'Zonas', 'M3 4h14v12H3zM9 7a3 3 0 1 0 0 6 3 3 0 0 0 0-6M14 6.500v.01M14.500 9.500v.01M14 13v.01'],
  ['efectos', 'Efectos', 'M8.500 3.500 10 8l4.500 1.500L10 11l-1.500 4.500L7 11 2.500 9.500 7 8zM15 13l.7 1.800 1.800.7-1.800.7L15 18l-.7-1.800-1.800-.7 1.800-.7zM15.500 2.500v3M14 4h3'],
  ['encuadre', 'Encuadre', 'M6 2v12h12M2 6h12v12'],
  ['retrato', 'Retrato', 'M10 10.5a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7M3.5 17.5c.8-3.4 3.4-5 6.5-5s5.7 1.6 6.500 5'],
  ['marco', 'Marco', 'M2.5 3.5h15v13h-15zM6 7h8v6H6z'],
];
let pestana = 'pelicula', herramienta = null;      // herramienta: { tipo, zona, borra }
const bTabs = TABS.map(([id, texto, d]) => {
  const b = el('button', { type: 'button', onclick: () => irA(id) }); b.dataset.id = id; b.setAttribute('role', 'tab'); b.setAttribute('aria-controls', `hoja-${id}`);
  b.innerHTML = `<svg viewBox="0 0 20 20" aria-hidden="true"><path d="${d}"/></svg>`; b.append(texto); $('riel').append(b); return [id, b];
});
$('riel').addEventListener('keydown', (e) => { const d = { ArrowDown: 1, ArrowUp: -1 }[e.key]; if (!d) return; e.preventDefault(); const i = bTabs.findIndex(([k]) => k === pestana), q = bTabs[(i + d + bTabs.length) % bTabs.length]; irA(q[0]); q[1].focus(); });
export function irA(id) {
  const antes = pestana; pestana = id; herramienta = null;
  for (const [k, b] of bTabs) { b.setAttribute('aria-selected', k === id); b.tabIndex = k === id ? 0 : -1; $(`hoja-${k}`).hidden = k !== id; }
  $('ficha').hidden = id !== 'pelicula'; capas.caja.hidden = !CON_CAPAS.includes(id); $('panel').scrollTop = 0;
  if ((antes === 'encuadre') !== (id === 'encuadre')) vista.entera = true;
  reflejarHerramienta(); if (motor.foto) reflejar();
}

/** Lo que se puede poner en cada capa. Lo demás es de la foto entera. */
const CON_CAPAS = ['pelicula', 'luz', 'color', 'efectos'];
const capas = panelCapas({
  ajustes: () => ajustes, aplicar: (a) => aplicar(a), cambiar: (a) => { cambiar(a); pedir(); }, soltar: () => soltar(), buscando: () => !!preparando, haySujeto: () => !!mascaras.figura || (ajustes.trazos ?? []).some((t) => t.z === 'sujeto'),
  alPlegar: (si) => almacen.cargar('preferencias', {}).then((p) => { (p.apartados ??= {}).Capas = si; almacen.guardar('preferencias'); }),
  elegir(a) { if (a === ajustes) return; ajustes = a; if (herramienta) tomar(null); claveSobre = ''; recordar(); reflejar(); },
});
$('controles').before(capas.caja);

// ---- Vista ----
const vista = { sin: null, avisos: false, zoom: 1, x: 0, y: 0, entera: true, antes: false, dividir: false, corte: 0.5 };
const dpr = () => window.devicePixelRatio || 1;
/** Lo que se pinta: al encuadrar se ve la foto entera, sin marco. */
const mostrados = () => (pestana === 'encuadre' ? { ...ajustes, recorte: null, marco: '', limita: true } : vista.sin ? { ...ajustes, ...deFabrica(vista.sin) } : ajustes);
const deFabrica = (ids) => { const d = inicio(elegida(ajustes)); return Object.fromEntries(ids.map((k) => [k, d[k] ?? AJUSTES[k]])); };
const medidas = () => motor.salida(mostrados());

function encajar(m) {
  const g = (pestana === 'encuadre' ? 44 : 24) * dpr();
  vista.zoom = Math.min((lienzo.width - 2 * g) / m.W, (lienzo.height - 2 * g) / m.H, 1); vista.x = m.W / 2; vista.y = m.H / 2;
}
function limitar(m) {
  const eje = (c, foto, sitio) => { const medio = sitio / vista.zoom / 2; return foto <= medio * 2 ? foto / 2 : Math.min(foto - medio, Math.max(medio, c)); };
  vista.x = eje(vista.x, m.W, lienzo.width); vista.y = eje(vista.y, m.H, lienzo.height);
}
function acercar(zoom, px = lienzo.width / 2, py = lienzo.height / 2) {
  if (!motor.foto) return;
  const m = medidas(), minimo = Math.min((lienzo.width * 0.5) / m.W, (lienzo.height * 0.5) / m.H, 1), z = Math.min(8, Math.max(minimo, zoom));
  const dx = px - lienzo.width / 2, dy = py - lienzo.height / 2;
  vista.x += dx / vista.zoom - dx / z; vista.y += dy / vista.zoom - dy / z; vista.zoom = z; vista.entera = false; pedir();
}
const entera = () => { vista.entera = true; pedir(); };

let pendiente = 0, origen = [0, 0];
function pedir() { if (visible) pendiente ||= requestAnimationFrame(dibujar); }
function dibujar() {
  pendiente = 0;
  if (!motor.foto || !visible || motor.gl.isContextLost()) return;
  const a = mostrados(), m = motor.salida(a);
  if (vista.entera) encajar(m); else limitar(m);
  mascaras.actualizar(ajustes);
  origen = [Math.round(vista.x * vista.zoom - lienzo.width / 2), Math.round(vista.y * vista.zoom - lienzo.height / 2)];
  const cx = Math.round(vista.corte * lienzo.width);
  const falta = motor.pintar(a, { paso: 1 / vista.zoom, desp: origen, corte: vista.antes ? 1e9 : vista.dividir ? cx : -1, avisos: vista.avisos && !vista.antes, verZona: zonaVista() });
  if (!falta || a !== afinada) { turnoFino++; clearTimeout(relojFino); afinada = null; if (falta) { afinada = a; relojFino = setTimeout(afinar, 160, a); } }
  pintarSobre(a, m, cx);
  corte.hidden = !vista.dividir || vista.antes;
  corte.style.left = `${lienzo.offsetLeft + vista.corte * lienzo.clientWidth}px`; corte.setAttribute('aria-valuenow', Math.round(vista.corte * 100));
  $('zoom').textContent = `${Math.round(vista.zoom * 100)} %`;
}
/** Con capas y la foto de cerca, el detalle completo llega al dejar quieto el control. */
let relojFino = 0, turnoFino = 0, afinada = null;
async function afinar(a) { const mio = ++turnoFino; if (await motor.afinar(a, () => mio === turnoFino && visible && !exportando)) pedir(); else if (afinada === a) afinada = null; }
new ResizeObserver(([e]) => {
  const t = e.devicePixelContentBoxSize?.[0], w = t ? t.inlineSize : Math.round(e.contentRect.width * dpr()), h = t ? t.blockSize : Math.round(e.contentRect.height * dpr());
  if (!w || !h) return;
  lienzo.width = sobre.width = w; lienzo.height = sobre.height = h; claveSobre = '';
  cancelAnimationFrame(pendiente); dibujar();       // en el mismo cuadro, sin parpadeo
}).observe(lienzo);

// ---- Lo que va encima: marco, textos, recorte y zonas ----
let claveSobre = '', cursor = null, verZonas = true, textoSel = -1;
const info = () => ({ medir, fecha: meta.fecha });
function pintarSobre(a, m, cx) {
  const c = sobre.getContext('2d'), herra = pestana === 'encuadre' || herramienta || textoSel >= 0;
  const l = asas(a, m), clave = herra || l.length ? '' : JSON.stringify([origen, vista.zoom, vista.antes, vista.dividir && cx, a.marco, a.formaSello, a.numSellos, a.tamSello, a.papelSello, a.centroSello, a.grosorMarco, a.rotulo, a.textos, a.pelicula, a.semillaFuga, a.efecto, a.fechaEfecto, a.recorte, !!medir]);
  if (clave && clave === claveSobre) return;
  claveSobre = clave;
  c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, sobre.width, sobre.height);
  if (vista.antes) return;
  const z = vista.zoom;
  if (hayCapa(a)) {
    c.save(); if (vista.dividir) { c.beginPath(); c.rect(cx, 0, sobre.width, sobre.height); c.clip(); }
    c.setTransform(z, 0, 0, z, -origen[0], -origen[1]); dibujarCapa(c, a, m, info()); c.restore();
  }
  c.setTransform(1, 0, 0, 1, 0, 0);
  if (pestana === 'encuadre') return pintarRecorte(c, m);
  if (textoSel >= 0 && pestana === 'marco') { const t = ajustes.textos?.libres?.[textoSel]; if (t) { const q = cajaTexto(c, t, m.w, m.h), p = 6 * dpr(); c.save(); c.translate((t.x * m.w + m.x) * z - origen[0], (t.y * m.h + m.y) * z - origen[1]); c.rotate(((t.giro || 0) * Math.PI) / 180); c.strokeStyle = '#fff'; c.lineWidth = dpr(); c.setLineDash([5 * dpr(), 4 * dpr()]); c.strokeRect((-q.w * z) / 2 - p, (-q.h * z) / 2 - p, q.w * z + 2 * p, q.h * z + 2 * p); c.restore(); } }
  if (l.length && !herramienta) pintarAsas(c, l, (x, y) => [(x + m.x) * z - origen[0], (y + m.y) * z - origen[1]], z);
  if ((herramienta?.tipo === 'pincel' && verZonas) || herramienta?.tipo === 'objeto') pintarZona(c, a, m);
  if (herramienta?.tipo === 'mancha') {
    const { w, h } = motor.foto, L = Math.max(w, h);
    for (const [x, y, r] of ajustes.manchas ?? []) { const [u, v] = aPantalla(a, m, x, y); for (const [k, g] of [['#000a', 3], ['#fff', 1.4]]) { c.strokeStyle = k; c.lineWidth = g * dpr(); c.beginPath(); c.arc(u, v, r * L * z, 0, 7); c.stroke(); } }
  }
  if (cursor && pincel()) { const r = radioPincel() * Math.max(motor.foto.w, motor.foto.h) * z; for (const [k, g] of [['#000a', 3], ['#fff', 1.3]]) { c.strokeStyle = k; c.lineWidth = g * dpr(); c.beginPath(); c.arc(cursor[0], cursor[1], Math.max(2, r), 0, 7); c.stroke(); } }
}
const ACENTO = '#ff7d4f';
const COLOR_ZONA = { piel: [255, 120, 90], ojos: [90, 170, 255], cejas: [250, 210, 80], labios: [255, 80, 160], sujeto: [255, 90, 70], vidrio: [90, 190, 255] };
const pincel = () => herramienta?.tipo === 'pincel' || herramienta?.tipo === 'mancha';
/** Asas de los efectos que se ven ahora, en píxeles de la foto encuadrada. */
function asas(a, m) {
  if (!motor.foto) return []; const suelto = pestana === 'marco' && a.marco === 'sellos' && a.numSellos === 1;
  if (suelto) { const [q] = colocarSellos(a, m.w, m.h); return [{ x: q.x, y: q.y, tipo: 'rombo', mueve: (x, y) => ({ centroSello: [x / m.w, y / m.h].map((v) => +Math.min(1, Math.max(0, v)).toFixed(4)) }) }]; }
  if (pestana !== 'efectos' && pestana !== 'zonas') return [];
  const { w, h } = motor.foto, e = encuadre(a, w, h), L = lente(perfil, a, w, h), aFotoDe = (x, y) => { const [u, v] = aPantalla(a, m, x, y); return [(u + origen[0]) / vista.zoom - m.x, (v + origen[1]) / vista.zoom - m.y]; };
  if (pestana === 'zonas') return asasZona(a, ctxZ.elegida, { aFotoDe, aArchivoDe: (x, y) => aFuente(e, L, w, h, x, y), tam: { w, h } });
  const l = asasDe({ ...a, reluz: a.reluz && { cuarto: {}, fondo: {}, ...a.reluz } }, sub, m, { luzElegida: ctxE.luzViva, aFotoDe, aArchivoDe: (x, y) => aFuente(e, L, w, h, x, y) });
  for (const q of l) if (q.tipo === 'luz') q.largoPx = Math.max(m.w, m.h); return l;
}
let tinte;
function pintarZona(c, a, m) {
  const l = mascaras.lienzos[herramienta.zona]; if (!l) return;
  tinte ??= new OffscreenCanvas(1, 1); if (tinte.width !== l.width || tinte.height !== l.height) { tinte.width = l.width; tinte.height = l.height; }
  const t = tinte.getContext('2d'); t.globalCompositeOperation = 'copy'; t.drawImage(l, 0, 0); t.globalCompositeOperation = 'source-in'; t.fillStyle = `rgb(${COLOR_ZONA[herramienta.zona]})`; t.fillRect(0, 0, l.width, l.height);
  // Tres puntos bastan para colocar la máscara del archivo sobre la foto encuadrada.
  const p = aPantalla(a, m, 0, 0), x = aPantalla(a, m, 1, 0), y = aPantalla(a, m, 0, 1);
  c.save(); c.beginPath(); c.rect(m.x * vista.zoom - origen[0], m.y * vista.zoom - origen[1], m.w * vista.zoom, m.h * vista.zoom); c.clip();
  c.globalAlpha = 0.42; c.setTransform((x[0] - p[0]) / l.width, (x[1] - p[1]) / l.width, (y[0] - p[0]) / l.height, (y[1] - p[1]) / l.height, p[0], p[1]); c.drawImage(tinte, 0, 0); c.restore();
}
/** Punto del archivo (0 a 1) -> píxel del lienzo. */
function aPantalla(a, m, x, y) {
  const { w, h } = motor.foto, M = encuadre(a, w, h).M, X = x * w, Y = y * h;
  const A = M[0] - X * M[6], B = M[1] - X * M[7], C = X * M[8] - M[2], D = M[3] - Y * M[6], E = M[4] - Y * M[7], F = Y * M[8] - M[5], d = A * E - B * D;
  return [((C * E - B * F) / d + m.x) * vista.zoom - origen[0], ((A * F - C * D) / d + m.y) * vista.zoom - origen[1]];
}
/** Píxel del lienzo -> píxel de la foto encuadrada, y -> punto del archivo. */
const aFoto = ([x, y], m = medidas()) => [(x + origen[0]) / vista.zoom - m.x, (y + origen[1]) / vista.zoom - m.y];
function aArchivo(p) { const a = mostrados(), { w, h } = motor.foto, q = aFoto(p); return aFuente(encuadre(a, w, h), lente(perfil, a, w, h), w, h, ...q); }

// ---- Recorte ----
const ASAS = [[0, 0], [0.5, 0], [1, 0], [1, 0.5], [1, 1], [0.5, 1], [0, 1], [0, 0.5]];
function pintarRecorte(c, m) {
  const r = ajustes.recorte ?? [0, 0, 1, 1], z = vista.zoom, x = r[0] * m.w * z - origen[0], y = r[1] * m.h * z - origen[1], w = r[2] * m.w * z, h = r[3] * m.h * z, d = dpr();
  c.fillStyle = 'rgba(20,20,20,.68)'; c.beginPath(); c.rect(0, 0, sobre.width, sobre.height); c.rect(x, y, w, h); c.fill('evenodd');
  if (gesto?.t === 'regla') { for (const [k, g] of [['#000a', 4], [ACENTO, 2]]) { c.strokeStyle = k; c.lineWidth = g * d; c.beginPath(); c.moveTo(...gesto.a); c.lineTo(...gesto.b); c.stroke(); } }
  c.strokeStyle = 'rgba(255,255,255,.38)'; c.lineWidth = d; const n = girando ? 8 : 3;
  for (let i = 1; i < n; i++) { c.beginPath(); c.moveTo(x + (w * i) / n, y); c.lineTo(x + (w * i) / n, y + h); c.moveTo(x, y + (h * i) / n); c.lineTo(x + w, y + (h * i) / n); c.stroke(); }
  c.strokeStyle = '#fff'; c.lineWidth = 1.5 * d; c.strokeRect(x, y, w, h); c.lineWidth = 4 * d; c.lineCap = 'butt';
  const l = Math.min(22 * d, w / 3, h / 3);
  for (const [a, b] of ASAS) { const X = x + a * w, Y = y + b * h; c.beginPath(); if (a !== 0.5) { const s = b === 0.5 ? [Y - l / 2, Y + l / 2] : [Y, Y + (b ? -l : l)]; c.moveTo(X, s[0]); c.lineTo(X, s[1]); } if (b !== 0.5) { const s = a === 0.5 ? [X - l / 2, X + l / 2] : [X, X + (a ? -l : l)]; c.moveTo(s[0], Y); c.lineTo(s[1], Y); } c.stroke(); }
}
const proporcion = () => { const [w, h] = orientada(ajustes, motor.foto.w, motor.foto.h); if (!ajustes.proporcion) return 0; if (ajustes.proporcion === 'original') return w / h; if (ajustes.proporcion === 'marco') return ajustes.recorte ? (ajustes.recorte[2] * w) / (ajustes.recorte[3] * h) : w / h; const [a, b] = ajustes.proporcion.split(':'); return a / b; };
function moverRecorte(ini, asa, dx, dy) {
  const m = medidas(), P = proporcion() / (m.w / m.h), min = 0.03; let [x, y, w, h] = ini;
  if (!asa) { x += dx; y += dy; } else {
    let x1 = x + w, y1 = y + h; const [a, b] = asa;
    if (a === 0) x = Math.min(x + dx, x1 - min); if (a === 1) x1 = Math.max(x1 + dx, x + min);
    if (b === 0) y = Math.min(y + dy, y1 - min); if (b === 1) y1 = Math.max(y1 + dy, y + min);
    w = x1 - x; h = y1 - y;
    if (P) {
      const cx = x + w / 2, cy = y + h / 2;
      if (a === 0.5) w = h * P; else if (b === 0.5) h = w / P; else if (w / h > P) h = w / P; else w = h * P;
      x = a === 0 ? x1 - w : a === 1 ? x : cx - w / 2; y = b === 0 ? y1 - h : b === 1 ? y : cy - h / 2;
    }
  }
  const { w: W, h: H } = motor.foto, va = (r) => cabe({ ...ajustes, recorte: r }, W, H);
  if (!asa) { const prev = ajustes.recorte ?? ini; for (const r of [[x, y, w, h], [x, prev[1], w, h], [prev[0], y, w, h]]) if (va(r)) { ajustes = { ...ajustes, recorte: r }; break; } }
  else { let r = [x, y, w, h]; for (let i = 0; i < 14 && !va(r); i++) { const p = ajustes.recorte ?? ini; r = r.map((v, k) => (v + p[k]) / 2); } if (va(r)) ajustes = { ...ajustes, recorte: r }; }
  pedir();
}

// ---- Tira de películas ----
const grupos = [['Con datos reales', (p) => p.datos], ['A ojo', (p) => !p.datos && !p.neutra]];
const cuadros = PELICULAS.map((p, i) => {
  const grupo = grupos.find(([, es]) => es(p) && !es(PELICULAS[i - 1]));
  if (grupo) $('tira').append(el('span', { className: 'separa', textContent: grupo[0] }));
  const b = el('button', { type: 'button', className: 'cuadro', title: p.base ? `${p.nota}\nDatos: ${p.base}` : p.nota, onclick: () => elegir(p.id) }), c = el('canvas');
  b.setAttribute('role', 'radio'); b.append(c, el('span', {}, el('b', { textContent: p.nombre, style: 'font-weight:400' }), p.iso)); $('tira').append(b);
  return { p, b, c };
});
$('tira').addEventListener('keydown', (e) => {
  const d = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key]; if (!d) return;
  e.preventDefault(); const i = cuadros.findIndex((q) => q.p.id === ajustes.pelicula), q = cuadros[(i + d + cuadros.length) % cuadros.length]; elegir(q.p.id); q.b.focus();
});
const cambiar = (c) => { ajustes = { ...ajustes, ...c }; };
const aplicar = (c, paso) => { cambiar(c); anotar(paso); reflejar(); };
// La tira enseña películas o preajustes, siempre sobre tu foto.
let tiraDe = 'peliculas', preajustes = [];
const selTira = el('div', { className: 'elige-tira' }), cajaPre = el('div', { className: 'tira-pre', hidden: true }), cajaPeli = el('div', { className: 'tira-pre' });
cajaPeli.append(...$('tira').children); $('tira').append(selTira, cajaPeli, cajaPre);
const bTira = [['peliculas', 'Películas'], ['preajustes', 'Preajustes'], ['versiones', 'Versiones'], ['referencias', 'Referencias']].map(([k, t]) => { const b = el('button', { type: 'button', textContent: t, onclick: () => { plegarTira(false); verTira(k); } }); selTira.append(b); return [k, b]; });
// El panel se ensancha arrastrando su borde; los deslizadores largos permiten ajustes más finos.
const ANCHO_PANEL = [300, 620], asaPanel = el('div', { className: 'asa-panel con-foto', title: 'Arrastra para cambiar el ancho. Doble clic para el ancho normal', tabIndex: 0 });
asaPanel.setAttribute('role', 'separator'); asaPanel.setAttribute('aria-orientation', 'vertical'); asaPanel.setAttribute('aria-label', 'Ancho del panel'); $('panel').after(asaPanel);
const ponerAncho = (w) => { const s = $('panel').parentElement.style; if (w) s.setProperty('--ancho-panel', `${Math.min(ANCHO_PANEL[1], Math.max(ANCHO_PANEL[0], Math.round(w)))}px`); else s.removeProperty('--ancho-panel'); };
const guardaAncho = (w) => almacen.cargar('preferencias', {}).then((p) => { if (w) p.anchoPanel = Math.round(w); else delete p.anchoPanel; almacen.guardar('preferencias'); });
{ let g = null; const ancho = () => $('panel').getBoundingClientRect().width;
  asaPanel.addEventListener('pointerdown', (e) => { if (e.button) return; asaPanel.setPointerCapture(e.pointerId); g = { x: e.clientX, w: ancho() }; });
  asaPanel.addEventListener('pointermove', (e) => { if (g && asaPanel.hasPointerCapture(e.pointerId)) { g.movido = true; ponerAncho(g.w + g.x - e.clientX); } });
  asaPanel.addEventListener('lostpointercapture', () => { if (g?.movido) guardaAncho(ancho()); g = null; });
  asaPanel.addEventListener('dblclick', () => { ponerAncho(0); guardaAncho(0); });
  asaPanel.addEventListener('keydown', (e) => { const d = { ArrowLeft: 20, ArrowRight: -20 }[e.key]; if (d) { e.preventDefault(); e.stopPropagation(); ponerAncho(ancho() + d); guardaAncho(ancho()); } });
}
// La tira está en todos los apartados, así la foto no cambia de tamaño al pasar de uno a otro. Se puede plegar.
let tiraPlegada = false; const bPliega = el('button', { type: 'button', className: 'pliega-tira', onclick: () => plegarTira(!tiraPlegada) }, icono('m5 7.500 5 5 5-5')); selTira.append(bPliega);
function plegarTira(si, guarda = true) { if (tiraPlegada === si && guarda) return; tiraPlegada = si; $('tira').classList.toggle('plegada', si); bPliega.title = si ? 'Mostrar la tira (T)' : 'Ocultar la tira (T)'; bPliega.setAttribute('aria-label', bPliega.title); bPliega.setAttribute('aria-expanded', !si); if (guarda) almacen.cargar('preferencias', {}).then((p) => { p.tiraPlegada = si; almacen.guardar('preferencias'); }); if (!si) refrescarMinis(0); }
async function verTira(k) {
  tiraDe = k; for (const [q, b] of bTira) b.setAttribute('aria-pressed', q === k); cajaPeli.hidden = k !== 'peliculas'; cajaPre.hidden = k === 'peliculas'; $('tira').scrollLeft = 0;
  almacen.cargar('preferencias', {}).then((p) => { p.tira = k; almacen.guardar('preferencias'); }); if (k === 'preajustes') await listarTira(); if (k === 'referencias') await listarReferencias(); if (k === 'versiones') await listarVersiones(); refrescarMinis(0);
}
// Versiones: varios revelados de la misma foto, para comparar o para entregar de dos maneras.
const fechaCorta = (t) => new Date(t).toLocaleDateString('es', { day: 'numeric', month: 'short' });
async function listarVersiones() {
  const V = await almacen.cargar('versiones', {}), id = archivo?.id, l = (id && V[id]) || [];
  const guarda = () => { if (l.length) V[id] = l; else delete V[id]; almacen.guardar('versiones'); };
  preajustes = l.map((v) => {
    const c = el('canvas'), t = el('b', { textContent: v.nombre, style: 'font-weight:400' }), q = el('button', { type: 'button', className: 'cuadro', title: `${v.nombre}, del ${fechaCorta(v.fecha)}. Doble clic para cambiar el nombre`, onclick: () => { ajustes = almacen.completar(v.a); vista.entera = true; anotar(`«${v.nombre}»`); reflejar(); }, ondblclick: () => nombrar(v) }, c, el('span', {}, t));
    return { v, c, b: q, caja: el('div', { className: 'cuadro-mio' }, q, el('button', { type: 'button', className: 'quitar', textContent: '×', title: `Eliminar ${v.nombre}`, ariaLabel: `Eliminar ${v.nombre}`, onclick: async () => { const i = l.indexOf(v); l.splice(i, 1); guarda(); await listarVersiones(); refrescarMinis(0); avisar(`Versión «${v.nombre}» eliminada.`); } })) };
  });
  const nombrar = (v) => { const q = preajustes.find((x) => x.v === v), n = el('input', { className: 'campo', value: v.nombre, maxLength: 30, onblur: () => { v.nombre = n.value.trim() || v.nombre; guarda(); listarVersiones().then(() => refrescarMinis(0)); } }); n.setAttribute('aria-label', 'Nombre de la versión'); n.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Enter') n.blur(); }); q.b.replaceWith(n); n.focus(); n.select(); };
  const nueva = el('button', { type: 'button', className: 'boton borde', textContent: 'Guardar versión', title: 'Guarda cómo está la foto ahora, para volver cuando quieras', disabled: !id, onclick: async () => { if (l.length >= 20) return avisar('Una foto admite 20 versiones.'); const ya = l.find((v) => iguales(almacen.completar(v.a), ajustes)); if (ya) return avisar(`Así está guardada en «${ya.nombre}».`); let n = l.length + 1; while (l.some((v) => v.nombre === `Versión ${n}`)) n++; l.push({ k: Date.now().toString(36), nombre: `Versión ${n}`, fecha: Date.now(), a: almacen.resumir(ajustes) }); guarda(); await listarVersiones(); refrescarMinis(0); } });
  cajaPre.replaceChildren(el('div', { className: 'pre-acciones' }, nueva), ...(l.length ? preajustes.map((q) => q.caja) : [el('p', { className: 'nota', textContent: id ? 'Guarda varios revelados de esta foto: color y blanco y negro, o dos recortes. Cada uno queda aquí para volver a él.' : 'Abre una foto de tu disco para guardar versiones.' })])); marcarPreajuste();
}
// Referencias: tu foto con el aire de cada imagen guardada, y la imagen en la esquina.
const muestras = new Map(), pixeles = (im, lado) => { const k = lado / Math.max(im.width, im.height), c = new OffscreenCanvas(Math.max(1, Math.round(im.width * k)), Math.max(1, Math.round(im.height * k))), g = c.getContext('2d', { willReadFrequently: true }); g.imageSmoothingQuality = 'high'; g.drawImage(im, 0, 0, c.width, c.height); return g.getImageData(0, 0, c.width, c.height); };
async function muestraDe(id) { if (!muestras.has(id)) { const r = await fetch(nativo.urlFoto(id, { lado: 400 })); if (!r.ok) throw new Error('No se encuentra esa referencia.'); const im = await createImageBitmap(await r.blob()); muestras.set(id, { im, px: pixeles(im, 200) }); if (muestras.size > 40) muestras.delete(muestras.keys().next().value); } return muestras.get(id); }
const SIN_AIRE = { curvas: AJUSTES.curvas, saturacion: 0, lut: AJUSTES.lut, grano: 0, marco: '', efecto: '', textos: null };
/** Copia los tonos y la saturación de una referencia a la foto abierta. */
const fuerzaAire = async () => ((await almacen.cargar('preferencias', {})).aire ?? 60) / 100;
export async function copiarDe(id) { if (!motor.foto) throw new Error('Abre antes una foto en Revelar.'); const { px } = await muestraDe(id), r = copiarAire(motor.miniatura({ ...ajustes, ...SIN_AIRE }, 200), px, await fuerzaAire()); aplicar({ ...r, lut: AJUSTES.lut }, 'Copiar el aire de una referencia'); }
async function listarReferencias() {
  const d = nativo.esPrograma ? await almacen.cargar('referencias', { carpetas: [], lista: [] }) : { lista: [] }, l = [...d.lista].sort((a, b) => b.e - a.e || b.t - a.t).slice(0, 24);
  preajustes = l.map((r) => { const c = el('canvas'), b = el('button', { type: 'button', className: 'cuadro', title: r.nombre, onclick: () => copiarDe(`r:${r.id}`).catch((e) => avisar(e.message)) }, c, el('span', {}, el('b', { textContent: r.nombre, style: 'font-weight:400' }))); return { ref: `r:${r.id}`, c, b, caja: b }; });
  cajaPre.replaceChildren(...(l.length ? preajustes.map((q) => q.caja) : [el('p', { className: 'nota', textContent: 'Guarda imágenes en la sala Referencias y aquí verás tu foto con el aire de cada una.' })]));
}
const prepararTira = (p) => verTira(p.tira ?? 'peliculas');
async function listarTira() {
  const b = (t, title, f) => el('button', { type: 'button', className: 'boton borde', textContent: t, title, onclick: f });
  preajustes = (await listarPreajustes()).map((p) => {
    const c = el('canvas'), q = el('button', { type: 'button', className: 'cuadro', title: p.nombre, onclick: () => aplicarPreajuste(p) }, c, el('span', {}, el('b', { textContent: p.nombre, style: 'font-weight:400' }))), mio = !p.id.startsWith('f-');
    return { p, c, b: q, caja: mio ? el('div', { className: 'cuadro-mio' }, q, el('button', { type: 'button', className: 'quitar', textContent: '×', title: `Eliminar ${p.nombre}`, ariaLabel: `Eliminar ${p.nombre}`, onclick: async () => { await borrarPreajuste(p.id); await listarTira(); refrescarMinis(0); } })) : q };
  });
  cajaPre.replaceChildren(el('div', { className: 'pre-acciones' }, b('Guardar este', 'Guarda el aspecto de esta foto como preajuste', dialogoPreajuste), b('Importar', 'Tablas .cube y preajustes .xmp', importar)), ...preajustes.map((q) => q.caja)); marcarPreajuste();
}
const marcarPreajuste = () => { if (tiraDe === 'versiones') { for (const q of preajustes) q.b.setAttribute('aria-checked', iguales(almacen.completar(q.v.a), ajustes)); return; } const s = JSON.stringify(aspecto(ajustes)); for (const q of preajustes) q.b.setAttribute('aria-checked', JSON.stringify(aspecto(vestir(ajustes, q.p))) === s); };
async function aplicarPreajuste(p) { const a = vestir(ajustes, p); await tenerLut(motor, a); ajustes = a; anotar(`Preajuste «${p.nombre}»`); reflejar(); }
function dialogoPreajuste() {
  const n = el('input', { className: 'campo', maxLength: 40, placeholder: 'Nombre' }), luz = el('input', { type: 'checkbox' }), d = el('dialog', { className: 'dialogo' }); n.setAttribute('aria-label', 'Nombre del preajuste');
  const f = el('form', { method: 'dialog', className: 'hueco relleno', onsubmit: async (e) => { e.preventDefault(); const t = n.value.trim(); if (!t) return n.focus(); await anadirPreajuste({ nombre: t, a: aspecto(ajustes, luz.checked) }); d.close(); await verTira('preajustes'); avisar(`Preajuste «${t}» guardado.`); } }, el('h2', { textContent: 'Guardar preajuste' }), n, el('label', { className: 'casilla' }, luz, 'Incluir exposición y color de la luz'), el('p', { className: 'nota', textContent: 'No guarda recorte, retoques ni textos: son de cada foto.' }), el('div', { className: 'fila' }, boton('Guardar', () => {}, 'boton principal'), boton('Cancelar', () => d.close())));
  f.querySelector('.principal').type = 'submit'; d.append(f); d.addEventListener('keydown', (e) => e.stopPropagation()); d.addEventListener('close', () => d.remove()); document.body.append(d); d.showModal(); n.focus();
}
const selPre = el('input', { type: 'file', accept: '.cube,.xmp', multiple: true, hidden: true }); document.body.append(selPre); const importar = () => selPre.click();
selPre.onchange = async () => {
  const l = [...selPre.files]; selPre.value = ''; let ultimo; const malos = [];
  for (const f of l) try {
    if (f.size > 40e6) throw new Error('El archivo es demasiado grande.'); const t = await f.text(), nom = f.name.replace(/\.[^.]+$/, '');
    if (/\.cube$/i.test(f.name)) { const q = leerCube(t), id = `t-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`; await guardarLut(id, q); ultimo = await anadirPreajuste({ nombre: nom.slice(0, 40), a: { pelicula: 'neutra', grano: 0, halo: 0, lut: id } }); } else { const q = leerXmp(t); ultimo = await anadirPreajuste({ nombre: (q.nombre || nom).slice(0, 40), a: q.a }); }
  } catch (e) { malos.push(`${f.name}: ${e.message}`); }
  await verTira('preajustes'); if (ultimo && motor.foto) await aplicarPreajuste(ultimo); avisar(malos.length ? malos.join(' ') : l.length === 1 ? `«${ultimo.nombre}» importado.` : `${l.length} preajustes importados.`);
};
function elegir(id) { if (id !== ajustes.pelicula) aplicar({ pelicula: id }); }

// Miniaturas y medidores: esperan a que sueltes el control para no quitarle fluidez a la foto.
let relojMini, turno = 0, tipoMedidor = 'histograma', imagen;
function refrescarMinis(espera = 140) {
  clearTimeout(relojMini);
  relojMini = setTimeout(async () => {
    const mio = ++turno; if (!motor.foto || !visible || motor.gl.isContextLost()) return;
    imagen = motor.miniatura(ajustes, 256); if (ajustes.textos) { medir = analizar(imagen); pedir(); }
    grafico(); if (curva.visible?.()) curva.histograma(motor.miniatura({ ...ajustes, ...antesDeCurva() }, 160));
    if (tiraPlegada) return;
    const SIN = { grano: 0, efecto: '', optica: '', vidrio: '', arcoiris: 0, chispas: 0, estrella: 0 };
    if (tiraDe === 'referencias') {
      const base = motor.miniatura({ ...ajustes, ...SIN_AIRE }, 200), fuerza = await fuerzaAire();
      for (const { ref, c } of preajustes) {
        const m = await muestraDe(ref).catch(() => null); if (mio !== turno) return; if (!m) continue;
        const img = motor.miniatura({ ...ajustes, ...SIN, ...copiarAire(base, m.px, fuerza), lut: AJUSTES.lut }, 264); c.width = img.width; c.height = img.height; const g = c.getContext('2d'); g.putImageData(img, 0, 0);
        const h = img.height * 0.4, w = Math.min(img.width * 0.5, h * m.im.width / m.im.height), z = w * m.im.height / m.im.width; g.fillStyle = '#fff'; g.fillRect(img.width - w - 10, img.height - z - 10, w + 4, z + 4); g.drawImage(m.im, img.width - w - 8, img.height - z - 8, w, z);
        await new Promise((r) => setTimeout(r)); if (mio !== turno) return;
      }
      return;
    }
    for (const { p, v, c } of tiraDe === 'peliculas' ? cuadros : preajustes) {
      const q = tiraDe === 'peliculas' ? { ...ajustes, pelicula: p.id, intensidad: 100, ...SIN } : v ? { ...almacen.completar(v.a), grano: 0 } : { ...vestir(ajustes, p), grano: 0 }; if (tiraDe !== 'peliculas') await tenerLut(motor, q); if (mio !== turno) return;
      const img = motor.miniatura(q, 264);
      c.width = img.width; c.height = img.height; c.getContext('2d').putImageData(img, 0, 0);
      await new Promise((r) => setTimeout(r)); if (mio !== turno) return;
    }
  }, espera);
}
const curva = {};
/** Lo que entra en la curva elegida: la foto sin ella. */
const antesDeCurva = () => { const c = { ...ajustes.curvas }; delete c.l; return { curvas: curva.canal?.() === 'l' && Object.keys(c).length ? c : null, lut: AJUSTES.lut, grano: 0, efecto: '' }; };
// Partes sin detalle: lo quemado y lo negro del todo.
const bAvisos = el('button', { type: 'button', className: 'avisos-luz', title: 'Señalar en la foto lo quemado (rojo) y lo negro del todo (azul). Tecla J', onclick: () => alternarAvisos() }, el('span'), el('span')); $('grafico').after(bAvisos);
const alternarAvisos = () => { vista.avisos = !vista.avisos; bAvisos.setAttribute('aria-pressed', vista.avisos); pedir(); }; bAvisos.setAttribute('aria-pressed', false);
function contarAvisos() { const d = imagen.data; let n = 0, b = 0; for (let i = 0; i < d.length; i += 4) { const m = Math.max(d[i], d[i + 1], d[i + 2]); if (m >= 255) b++; else if (m <= 1) n++; } const t = (v) => { const p = (v * 400) / d.length; return p < 0.05 ? '0 %' : `${p.toFixed(p < 10 ? 1 : 0).replace('.', ',')} %`; }; bAvisos.children[0].textContent = t(n); bAvisos.children[1].textContent = t(b); bAvisos.children[0].classList.toggle('hay', n * 400 > d.length * 0.5); bAvisos.children[1].classList.toggle('hay', b * 400 > d.length * 0.5); bAvisos.setAttribute('aria-label', `Negro sin detalle ${t(n)}, blanco quemado ${t(b)}. Señalar en la foto`); }
const elegirMedidor = opciones('', MEDIDORES, (v) => { tipoMedidor = v; elegirMedidor.poner(v); grafico(); });
$('medidores').append(elegirMedidor.caja); elegirMedidor.poner(tipoMedidor);
function grafico() {
  const c = $('grafico'); if (imagen) contarAvisos(); if (!imagen || !c.clientWidth || medidor(c, tipoMedidor, imagen)) return;
  const w = (c.width = c.clientWidth * dpr()), h = (c.height = c.clientHeight * dpr()), g = c.getContext('2d'), n = 128, cubos = [0, 1, 2].map(() => new Float32Array(n));
  for (let i = 0; i < imagen.data.length; i += 4) for (let k = 0; k < 3; k++) cubos[k][imagen.data[i + k] >> 1]++;
  const techo = Math.max(...cubos.flatMap((b) => [...b.slice(2, -2)].sort((a, z) => z - a).slice(3, 4))) * 1.15 || 1;
  g.globalCompositeOperation = 'screen';
  cubos.forEach((b, k) => { g.fillStyle = ['#c4453f', '#4a9a52', '#4470c8'][k]; g.globalAlpha = 0.55; g.beginPath(); g.moveTo(0, h); b.forEach((v, i) => g.lineTo((i / (n - 1)) * w, h - Math.min(1, v / techo) * h * 0.92)); g.lineTo(w, h); g.fill(); });
  const datos = porId(ajustes.pelicula).datos, p = preparada(ajustes), filtro = filtroDe(ajustes); g.globalAlpha = 1; g.lineWidth = 1.5 * dpr();
  ['#ff8d86', '#8fdc96', '#8fb2ff'].forEach((col, k) => {
    g.strokeStyle = col; g.beginPath();
    for (let i = 0; i <= 96; i++) { const x = (datos ? deCamara : aEscena)(decodificar(i / 96)) * 2 ** ajustes.exposicion, y = codificar((datos ? revelarDatos : revelar)(p, [x, x, x], ajustes.copia, filtro)[k]); g.lineTo((i / 96) * w, h - y * (h - 2 * dpr()) - dpr()); }
    g.stroke();
  });
}

// ---- Herramientas del panel ----
let relojGiro, girando = false, tamPincel = 30, tamZona = 62;      // en las zonas se pintan partes grandes
const tamAhora = () => (pestana === 'zonas' ? tamZona : tamPincel), ponTam = (v) => { if (pestana === 'zonas') tamZona = v; else tamPincel = v; };
const radioPincel = () => 0.004 * 2 ** (tamAhora() / 16);
const tomar = (h) => { herramienta = herramienta && h && herramienta.tipo === h.tipo && herramienta.zona === h.zona && herramienta.borra === h.borra ? null : h; reflejarHerramienta(); pedir(); };
const boton = (t, f, clase = 'boton borde') => el('button', { type: 'button', className: clase, textContent: t, onclick: f });
const botonesTool = [];
const botonTool = (t, h) => { const b = boton(t, () => tomar(h)); botonesTool.push([b, h]); return b; };
function reflejarHerramienta() {
  for (const [b, h] of botonesTool) b.setAttribute('aria-pressed', !!herramienta && herramienta.tipo === h.tipo && herramienta.zona === h.zona && !!herramienta.borra === !!h.borra);
  mesa.classList.toggle('pinta', pincel()); mesa.classList.toggle('apunta', !!herramienta && !pincel()); mesa.classList.toggle('encuadra', pestana === 'encuadre'); if (!herramienta) cursor = null; if (pestana !== 'marco') textoSel = -1; claveSobre = '';
}
const pincelTam = () => deslizador({ id: `pincel-${Math.random().toString(36).slice(2, 6)}`, nombre: 'Tamaño', min: 1, max: 100, inicial: 30 }, (v) => { ponTam(v); pedir(); }, () => {});

let buscando = false;
async function detectarCaras(callar) {
  if (buscando || !motor.foto) return; buscando = true;
  try {
    if (!nativo.esPrograma) throw new Error('La detección de caras funciona en el programa de Windows. Aquí puedes pintar las zonas con el pincel.');
    const f = archivo, c = await mascaras.detectar(ajustes.giro, nativo.buscarCaras); if (f !== archivo) return;
    if (c.length) { cambiar({ caras: c }); anotar(); reflejar(); if (!callar) avisar(c.length === 1 ? 'Una cara encontrada.' : `${c.length} caras encontradas.`); }
    else avisar('No encontré caras de frente. Pinta las zonas con el pincel.');
  } catch (e) { avisar(e?.message ?? String(e)); } finally { buscando = false; }
}
/** `solo`: lo pide un efecto, no la persona; en ese caso no repite la pregunta. */
async function detectarSujeto(solo = false) {
  const f = archivo; if (!(await modelosIa.pedir(['sujeto'], 'separar a la persona', { insiste: solo !== true })) && nativo.esPrograma && solo !== true) avisar('Sin ese modelo, el recorte es aproximado.'); if (f !== archivo) return;
  if (!ajustes.caras && nativo.esPrograma) { const c = await mascaras.detectar(ajustes.giro, nativo.buscarCaras).catch(() => []); if (c.length) cambiar({ caras: c }); }
  aplicar({ trazos: [...(ajustes.trazos ?? []).filter((t) => t.z !== 'sujeto'), { z: 'sujeto', auto: 1, g: ajustes.giro }] });
}
let tallaClic = 0;
/** Suma al sujeto el objeto que hay en ese punto, o lo quita. */
async function clicObjeto(x, y, borra, zona = 'sujeto') {
  const f = archivo; if (!(await modelosIa.pedir(['objeto'], 'elegir objetos con un clic')) || f !== archivo) return; const t = { z: zona, o: [+x.toFixed(4), +y.toFixed(4), tallaClic], ...(borra ? { b: 1 } : {}) };
  aplicar({ trazos: [...(ajustes.trazos ?? []), t] }); await mascaras.preparar(ajustes, (si) => ocupado(si ? 'Buscando el objeto…' : ''), pedir).catch(() => {}); pedir();
  if (f !== archivo || !mascaras.fallido(t) || !ajustes.trazos?.includes(t)) return;
  const q = ajustes.trazos.filter((v) => v !== t); aplicar({ trazos: q.length ? q : null }); avisar('Ahí no encontré ningún objeto. Prueba en otro punto.');
}
const sinZona = (zs) => { const t = (ajustes.trazos ?? []).filter((x) => !zs.includes(x.z)); return t.length ? t : null; };

// ---- Lo que los efectos necesitan de esta sala ----
let relojLento, progreso = null, cancelado = false, modelos = {}; const hayRuido = () => !!modelos.ruido || ia.desdeRaw(motor.foto, modelos), leerModelos = async () => { modelos = await ia.estado(); ctxE.verRuido?.(); }; leerModelos();
modelosIa.eventos.addEventListener('cambio', () => { if (modelosIa.enMarcha()) return; leerModelos().then(() => { if (motor.foto) prepararIa(); }); });
const ctxE = {};
function ctxEfectos() {
  return Object.assign(ctxE, {
    ajustes: () => ajustes, mover, soltar, aplicar, tomar, boton, botonTool, pincelTam, pedir, motor, mascaras,
    sinZona: (z) => aplicar({ trazos: sinZona(z) }), imagen: (c = {}) => motor.miniatura({ ...ajustes, ...c }, 256),
    centroSujeto() {
      const f = mascaras.figura, m = motor.salida({ ...ajustes, marco: '' }); if (!f || !motor.foto) return null; const b = mascaras.base(0); let x = 0, y = 0, s = 0; const alto = f.findIndex((q) => q > 0.6), y0 = Math.floor(alto / b.width), tope = y0 + b.height * 0.28;      // la cabeza, no el centro del cuerpo
      for (let i = 0; i < Math.min(f.length, tope * b.width); i += 3) if (f[i] > 0.5) { x += i % b.width; y += Math.floor(i / b.width); s++; } if (s < 30) return null;
      const [u, v] = aPantalla({ ...ajustes, marco: '' }, { ...m, x: 0, y: 0 }, x / s / b.width, y / s / b.height), l = (q) => +Math.min(0.95, Math.max(0.05, q)).toFixed(4); return [l((u + origen[0]) / vista.zoom / m.w), l((v + origen[1]) / vista.zoom / m.h)];
    },
    /** Un ambiente de luz colocado en esta foto: sigue a la cara, entra por donde ya entraba la luz y se guarda en coordenadas del archivo. */
    colocarLuces(r) {
      const { w, h } = motor.foto, a = { ...ajustes, marco: '' }, m = motor.salida(a), e = encuadre(a, w, h), L = lente(perfil, a, w, h), f = mascaras.figura, b = mascaras.base(0), centro = this.centroSujeto?.() ?? undefined, [cx, cy] = centro ?? [0.5, 0.3];
      const sitio = (u, v) => aFuente(e, L, w, h, u * m.w, v * m.h), en = (u, v) => { const [x, y] = sitio(u, v), c = (q, n) => Math.min(n - 1, Math.max(0, Math.round(q * (n - 1)))); return c(y, b.height) * b.width + c(x, b.width); };
      const im = { width: 96, height: 64, data: new Uint8ClampedArray(96 * 64 * 4) }; for (let i = 0; i < 96 * 64; i++) { const k = en((i % 96) / 95, Math.floor(i / 96) / 63) * 4; for (let q = 0; q < 3; q++) im.data[i * 4 + q] = b.data[k + q]; }      // la foto sin efectos
      const cara = (u, v) => { if (!f || Math.abs(v - cy) > 0.16 || Math.abs(u - cx) > 0.16) return 0.15; return f[en(u, v)] > 0.5 ? 1 : 0.15; };
      const q = colocar(r, { centro, derecha: vieneDeLaDerecha(im, cara, cx) }), lim = (v) => +Math.min(1.25, Math.max(-0.25, v)).toFixed(4);
      for (const l of q.luces) { const [x, y] = sitio(l.x, l.y); l.x = lim(x); l.y = lim(y); if (l.barra && ajustes.giro) l.ang = ((((l.ang ?? 0) - ajustes.giro * 90 + 90) % 180) + 180) % 180 - 90; }
      return q;
    },
    /** Si no se conocía la figura, espera a que la IA la encuentre. Devuelve si acaba de llegar. */
    async esperarFigura() {
      const f = archivo; if (mascaras.figura || !modelos.sujeto) return false; prepararIa();
      for (const t = Date.now(); f === archivo && !mascaras.figura && Date.now() - t < 25000;) await new Promise((r) => setTimeout(r, 120));
      return f === archivo && !!mascaras.figura;
    },
    encuadreAncho() {
      const { w, h } = motor.foto, [W, H] = orientada(ajustes, w, h), P = 2.39, c = this.centroSujeto?.() ?? [0.5, 0.5], r0 = ajustes.recorte ?? [0, 0, 1, 1]; cambiar({ proporcion: '2.39:1' }); ajustes = recorteDe(ajustes, w, h, P);
      // El recorte sube o baja para dejar al sujeto dentro.
      const r = [...ajustes.recorte], cy = r0[1] + c[1] * r0[3]; r[1] = Math.min(1 - r[3], Math.max(0, cy - r[3] * 0.45)); if (cabe({ ...ajustes, recorte: r }, w, h)) cambiar({ recorte: r }); vista.entera = true; anotar(); reflejar();
    },
    enPrograma: nativo.esPrograma, hayRuido, ruidoRaw: () => ia.desdeRaw(motor.foto, modelos), progresoRuido: () => progreso, limpiarRuido: () => (progreso != null ? void (cancelado = true) : limpiarRuido().catch((e) => { console.error(e); avisar(`No se pudo limpiar el ruido. ${e?.message ?? e}`); })),
  });
}
/** Limpia el ruido de la foto abierta. Devuelve si terminó. */
async function limpiarRuido(avance) {
  if (progreso != null || !motor.foto) return false;
  if (!hayRuido()) { const q = archivo; if (avance || !(await modelosIa.pedir([motor.foto.lineal && !modelos.raw ? 'raw' : 'ruido'], 'limpiar el ruido de esta foto')) || q !== archivo) return false; await leerModelos(); if (progreso != null) return false; }
  progreso = 0; cancelado = false; const f = archivo, ver = () => ctxE.verRuido?.(); ver();
  try {
    await completa; let ultimo = 0;
    const ok = await ia.limpiar(motor, f, { medio: ajustes.ruidoMedio, sigue: () => !cancelado && archivo === f, avance: (v) => { progreso = v; avance?.(v); if (performance.now() - ultimo > 250) { ultimo = performance.now(); ver(); } } });
    progreso = null; if (ok && f === archivo) { if (!ajustes.ruidoIA) aplicar({ ruidoIA: 80 }); else reflejar(); } if (ok || cancelado || avance || f !== archivo || hayRuido()) return ok;
  } finally { progreso = null; ver(); }
  return limpiarRuido();      // el sensor no admite la limpieza del RAW: hace falta el otro modelo
}

// ---- Zonas ----
let verZona = true;
const ctxZ = {
  elegida: '', ajustes: () => ajustes, mover, soltar, aplicar, tomar: (h) => (h ? (tomar(h), herramienta && ctxZ.ver(true)) : (herramienta = null, reflejarHerramienta(), pedir())), herramienta: () => herramienta, pincelTam, tam: () => tamZona, motor, avisar, puede: (k) => !!modelos[k],
  boton, viendo: () => verZona, refrescar: () => { claveSobre = ''; if (motor.foto) reflejar(); },
  async trasAnadir(tipo) { if (tipo !== 'cielo') return; const f = archivo; await prepararIa(); while (f === archivo && !('cielo' in mascaras.ia) && (ajustes.zonas ?? []).some((z) => z.tipo === 'cielo' && !z.oculta)) await new Promise((r) => setTimeout(r, 120)); if (f === archivo && 'cielo' in mascaras.ia && !mascaras.cielo) avisar('No encuentro cielo en esta foto. Puedes pintarlo.'); },
  ver(si) { verZona = si; claveSobre = ''; pedir(); if (motor.foto) ponerControles(ajustes, !porId(ajustes.pelicula).neutra); },
};
/** La zona que se tiñe de rojo, o -1. Se apaga sola al mover un ajuste, para ver el resultado. */
const zonaVista = () => { if (pestana !== 'zonas' || !verZona || vista.antes) return -1; return (ajustes.zonas ?? []).findIndex((z) => z.id === ctxZ.elegida && !z.oculta); };

const huecos = {
  locales: (caja) => panelZonas(caja, ctxZ),
  marcos(caja) {
    const reja = el('div', { className: 'reja-lentes' }); reja.setAttribute('role', 'radiogroup'); reja.setAttribute('aria-label', 'Marco'); caja.append(reja);
    const b = Object.entries(MARCOS).map(([id, m]) => { const c = el('canvas', { width: 168, height: 128 }), q = el('button', { type: 'button', title: m.nota ?? '', onclick: () => { mover('marco', id); soltar(); } }, c, m.corto ?? m.nombre); q.setAttribute('role', 'radio'); q.setAttribute('aria-label', m.nombre); dibujarMarco(c.getContext('2d'), 168, 128, id); reja.append(q); return [id, q]; });
    return (a) => b.forEach(([id, q]) => q.setAttribute('aria-checked', id === a.marco));
  },
  curvas: (caja) => editorCurvas(caja, { mover, soltar, api: curva, tomar: botonTool('Ajustar desde la foto', { tipo: 'curva' }) }),
  primarios: (caja) => editorPrimarios(caja, { mover, soltar }),
  auto(caja) { caja.append(boton('Revelado automático', () => { const q = $('controles').querySelector('.auto'); q.disabled = true; setTimeout(() => { try { aplicar(autoRevelar((c) => motor.miniatura({ ...ajustes, marco: '', grano: 0, vineta: 0, efecto: '', estrella: 0, optica: '', ...c }, 160), !!motor.foto.lineal), 'Revelado automático'); } finally { q.disabled = false; } }); }, 'boton borde auto')); },
  balance(caja) {
    const b0 = boton('Original', () => aplicar({ temperatura: 0, tinte: 0 }), 'opcion'), b1 = boton('Automático', balanceAuto, 'opcion'), gris = botonTool('Cuentagotas', { tipo: 'gris' }); gris.className = 'opcion'; gris.prepend(icono('m11.500 5.500 3 3M12.800 4.200l1.200-1.200a1.600 1.600 0 0 1 2.300 0l.7.7a1.600 1.600 0 0 1 0 2.300l-1.200 1.200zM13 7l-7 7-2.500 2.500L4 14l7-7')); gris.title = 'Haz clic en algo gris o blanco de la foto';
    b0.title = 'La luz tal como la registró la cámara'; caja.append(el('div', { className: 'fichas' }, b0, b1, gris)); return (a) => { b0.setAttribute('aria-pressed', !a.temperatura && !a.tinte); };
  },
  tonopiel(caja) {
    const n = el('p', { className: 'nota' }), b = botonTool('Tomar de la foto', { tipo: 'piel' }); caja.append(n, b);
    return (a) => { n.textContent = a.pielRef ? 'Usa el tono que elegiste en la foto.' : 'Usa un tono de piel medio. Toca una piel de la foto para partir de la suya.'; };
  },
  enderezar(caja) {
    const auto = (modo, t) => boton(t, () => enderezarAuto(modo), 'opcion'), r = botonTool('Regla', { tipo: 'regla' }); r.className = 'opcion'; r.title = 'Dibuja una línea sobre algo que deba quedar recto';
    caja.append(el('div', { className: 'opciones' }, el('span', { textContent: 'Automático' }), el('div', { className: 'fichas' }, auto('horizonte', 'Horizonte'), auto('verticales', 'Verticales'), auto('ambos', 'Ambos'), r)));
  },
  ruedas: (caja) => editorRuedas(caja, { mover, soltar }),
  mezcla: (caja) => editorMezcla(caja, { mover, soltar }),
  recorte(caja) {
    const P = [['', 'Libre'], ['original', 'Original'], ['1:1', '1:1'], ['4:5', '4:5'], ['5:4', '5:4'], ['3:2', '3:2'], ['2:3', '2:3'], ['4:3', '4:3'], ['16:9', '16:9'], ['2.39:1', '2,39:1'], ['9:16', '9:16'], ['65:24', 'Panorámica']];
    const o = opciones('Proporción', P, (v) => { const { w, h } = motor.foto; cambiar({ proporcion: v }); if (v) ajustes = recorteDe(ajustes, w, h, proporcion()); anotar(); reflejar(); });
    const girar = (s) => { const r = ajustes.recorte, g = (ajustes.giro + (s > 0 ? 1 : 3)) % 4, p = ajustes.proporcion; vista.entera = true; aplicar({ giro: g, recorte: r && (s > 0 ? [1 - r[1] - r[3], r[0], r[3], r[2]] : [r[1], 1 - r[0] - r[2], r[3], r[2]]), proporcion: p.includes(':') ? p.split(':').reverse().join(':') : p }); };
    const voltear = () => { const r = ajustes.recorte; aplicar({ voltear: !ajustes.voltear, giro: ajustes.giro % 2 ? (ajustes.giro + 2) % 4 : ajustes.giro, angulo: -ajustes.angulo, perspH: -ajustes.perspH, recorte: r && [1 - r[0] - r[2], r[1], r[2], r[3]] }); };
    const de = (t, d, f) => { const b = el('button', { type: 'button', className: 'boton borde icono', title: t, onclick: f }, icono(d)); b.setAttribute('aria-label', t); return b; };
    const volcar = () => { const r = ajustes.recorte; aplicar({ voltear: !ajustes.voltear, giro: ajustes.giro % 2 ? ajustes.giro : (ajustes.giro + 2) % 4, angulo: -ajustes.angulo, perspV: -ajustes.perspV, recorte: r && [r[0], 1 - r[1] - r[3], r[2], r[3]] }); };
    caja.append(o.caja, el('div', { className: 'fila' }, de('Girar a la izquierda', 'M4 5v4h4M4.300 8.700A6.300 6.300 0 1 1 4 12', () => girar(-1)), de('Girar a la derecha', 'M16 5v4h-4M15.700 8.700A6.300 6.300 0 1 0 16 12', () => girar(1)), de('Voltear de lado a lado', 'M10 3v14M7.500 6 2.500 14h5zM12.500 6l5 8h-5z', voltear), de('Voltear de arriba abajo', 'M3 10h14M6 7.500 14 2.500v5zM6 12.500l8 5v-5z', volcar), el('span', { className: 'hueco-flexible' }), boton('Quitar recorte', () => { cambiar({ proporcion: '', recorte: null }); ajustes = ajustarRecorte(ajustes, motor.foto.w, motor.foto.h); anotar(); reflejar(); })));
    return (a) => o.poner(a.proporcion);
  },
  lente(caja) {
    const q = el('input', { type: 'checkbox', onchange: () => aplicar({ lente: q.checked }) }), t = el('p', { className: 'nota' }); caja.append(el('label', { className: 'casilla' }, q, 'Corregir con el perfil de la lente'), t);
    return (a) => { q.checked = a.lente && !!perfil; q.disabled = !perfil; t.textContent = perfil ? perfil.nombre : meta.objetivo ? `Sin perfil para ${meta.objetivo}. Usa los controles.` : 'La foto no dice con qué lente se hizo.'; };
  },
  zonas(caja) {
    const Z = [['piel', 'Piel'], ['ojos', 'Ojos'], ['cejas', 'Cejas'], ['labios', 'Labios']]; let zona = 'piel', borra = false;
    const pinta = () => { if (herramienta?.tipo === 'pincel') herramienta = { tipo: 'pincel', zona, borra }; else return tomar({ tipo: 'pincel', zona, borra }); reflejarHerramienta(); pedir(); };
    const o = opciones('Pincel', Z, (v) => { zona = v; pinta(); o.poner(v); }), s = opciones('', [[false, 'Añadir'], [true, 'Quitar']], (v) => { borra = v; pinta(); s.poner(v); }), d = pincelTam(), n = el('p', { className: 'nota' });
    const ver = el('input', { type: 'checkbox', checked: true, onchange: () => { verZonas = ver.checked; claveSobre = ''; pedir(); } }); o.poner(''); s.poner(false); d.poner(tamPincel);
    const soltarPincel = boton('Dejar el pincel', () => tomar(null));
    caja.append(boton('Buscar caras', () => detectarCaras()), n, o.caja, s.caja, d.caja, el('label', { className: 'casilla' }, ver, 'Ver la zona mientras pinto'), el('div', { className: 'fila' }, soltarPincel, boton('Borrar zonas', () => aplicar({ caras: null, trazos: sinZona(['piel', 'ojos', 'cejas', 'labios']) }))));
    return (a) => { n.textContent = a.caras?.length ? (a.caras.length === 1 ? 'Una cara' : `${a.caras.length} caras`) : 'Marca las zonas solo, o píntalas tú.'; o.poner(herramienta?.zona ?? ''); };
  },
  manchas(caja) {
    const d = pincelTam(); d.poner(tamPincel); const n = el('p', { className: 'nota' });
    caja.append(botonTool('Quitar manchas', { tipo: 'mancha' }), n, d.caja, boton('Recuperar todas', () => aplicar({ manchas: null })));
    return (a) => { n.textContent = a.manchas?.length ? `${a.manchas.length} de 48. Haz clic en un círculo para recuperarla.` : 'Haz clic sobre cada mancha de la foto.'; };
  },
  sujeto(caja) {
    const d = pincelTam(); d.poner(tamPincel); const n = el('p', { className: 'nota' });
    const talla = opciones('Qué coge cada clic', [[0, 'Lo más claro'], [1, 'Una parte'], [2, 'Todo']], (v) => { tallaClic = v; talla.poner(v); }); talla.poner(tallaClic);
    const clics = el('div', { className: 'hueco', hidden: true }, el('div', { className: 'fila' }, botonTool('Añadir con un clic', { tipo: 'objeto', zona: 'sujeto', borra: false }), botonTool('Quitar con un clic', { tipo: 'objeto', zona: 'sujeto', borra: true })), talla.caja); clics.hidden = !nativo.esPrograma;
    caja.append(n, boton('Detectar sujeto', () => detectarSujeto()), clics, el('div', { className: 'fila' }, botonTool('Pintar', { tipo: 'pincel', zona: 'sujeto', borra: false }), botonTool('Quitar', { tipo: 'pincel', zona: 'sujeto', borra: true })), d.caja, boton('Borrar sujeto', () => aplicar({ trazos: sinZona(['sujeto']) })));
    return (a) => { n.textContent = (a.trazos ?? []).some((t) => t.z === 'sujeto') ? 'Sujeto marcado. Se usa aquí y en Movimiento.' : 'Detéctalo, elígelo con un clic o píntalo.'; };
  },
  ...huecosEfectos(ctxEfectos()),
  textos(caja) {
    const campo = (k, n, max) => { const q = el('input', { type: 'text', className: 'campo', placeholder: n, maxLength: max, oninput: () => comp({ [k]: q.value }), onchange: soltar }); q.setAttribute('aria-label', n); q.addEventListener('keydown', (e) => e.stopPropagation()); return q; };
    const comp = (c) => { const v = { semilla: 1, ...ajustes.textos?.comp, ...c }; mover('textos', limpio({ ...ajustes.textos, comp: v })); };
    const limpio = (t) => { const vacia = !t.comp || !(t.comp.titulo || t.comp.subtitulo || t.comp.nota); const r = { ...(vacia ? {} : { comp: t.comp }), ...(t.libres?.length ? { libres: t.libres } : {}) }; return Object.keys(r).length ? r : null; };
    const campos = { titulo: campo('titulo', 'Título', 80), subtitulo: campo('subtitulo', 'Subtítulo', 120), nota: campo('nota', 'Nota pequeña', 80) };
    const pareja = el('select', { className: 'campo', onchange: () => { comp({ pareja: pareja.value === '' ? '' : +pareja.value }); soltar(); } }, new Option('Tipografía automática', ''), ...PAREJAS.map((p, i) => new Option(p.nombre, i)));
    const tinta = opciones('Color', [['', 'Automático'], ['#ffffff', 'Blanco'], ['#141414', 'Negro'], ['#e9c46a', 'Oro']], (v) => { comp({ color: v }); soltar(); });
    const escala = deslizador({ id: 'texto-escala', nombre: 'Tamaño', min: 40, max: 180, inicial: 100 }, (v) => comp({ escala: v }), soltar), extra = el('div', {}, boton('Probar otra composición', () => { comp({ semilla: ((ajustes.textos?.comp?.semilla ?? 1) * 7 + 3) % 9973 }); soltar(); }), pareja, tinta.caja, escala.caja);
    // Textos sueltos
    const libre = (c) => { const l = ajustes.textos.libres.map((t, i) => (i === textoSel ? { ...t, ...c } : t)); mover('textos', { ...ajustes.textos, libres: l }); };
    const area = el('textarea', { className: 'campo', rows: 2, maxLength: 400, oninput: () => libre({ texto: area.value }), onchange: soltar }); area.setAttribute('aria-label', 'Texto suelto'); area.addEventListener('keydown', (e) => e.stopPropagation());
    const fuente = el('select', { className: 'campo', onchange: () => { libre({ fuente: fuente.value }); soltar(); } }, ...FUENTES.map((f) => Object.assign(new Option(f, f), { style: `font-family:"${f}"` }))), color = el('input', { type: 'color', oninput: () => libre({ color: color.value }), onchange: soltar }); color.setAttribute('aria-label', 'Color del texto');
    const tam = deslizador({ id: 'libre-tam', nombre: 'Tamaño', min: 1, max: 40, paso: 0.5, inicial: 7 }, (v) => libre({ tam: v }), soltar), giro = deslizador({ id: 'libre-giro', nombre: 'Giro', min: -180, max: 180, inicial: 0 }, (v) => libre({ giro: v }), soltar), negrita = el('input', { type: 'checkbox', onchange: () => { libre({ peso: negrita.checked ? 700 : 400 }); soltar(); } });
    const uno = el('div', {}, area, el('div', { className: 'fila' }, fuente, color), tam.caja, giro.caja, el('label', { className: 'casilla' }, negrita, 'Negrita'), boton('Eliminar texto', () => { const l = ajustes.textos.libres.filter((_, i) => i !== textoSel); textoSel = -1; aplicar({ textos: limpio({ ...ajustes.textos, libres: l }) }); }));
    caja.append(campos.titulo, campos.subtitulo, campos.nota, extra, boton('Añadir texto suelto', () => { const l = [...(ajustes.textos?.libres ?? []), { texto: 'Texto', x: 0.5, y: 0.5, tam: 7, fuente: 'Bahnschrift', color: '#ffffff', peso: 400, giro: 0 }]; textoSel = l.length - 1; aplicar({ textos: { ...ajustes.textos, libres: l } }); area.focus(); area.select(); }), uno);
    return (a) => {
      const c = a.textos?.comp; for (const [k, q] of Object.entries(campos)) if (document.activeElement !== q) q.value = c?.[k] ?? '';
      extra.hidden = !c; pareja.value = c?.pareja ?? ''; tinta.poner(c?.color ?? ''); escala.poner(c?.escala ?? 100);
      const t = a.textos?.libres?.[textoSel]; uno.hidden = !t; if (t) { if (document.activeElement !== area) area.value = t.texto; fuente.value = t.fuente; color.value = t.color; tam.poner(t.tam); giro.poner(t.giro ?? 0); negrita.checked = t.peso > 400; }
    };
  },
};

// ---- Ajustes e historial ----
function mover(id, v, encuadra) {
  cambiar({ [id]: v });
  if (encuadra) { girando = true; clearTimeout(relojGiro); relojGiro = setTimeout(() => { girando = false; claveSobre = ''; pedir(); }, 700); ajustes = ajustarRecorte({ ...ajustes, recorte: historia[punto].recorte }, motor.foto.w, motor.foto.h); }
  if (id === 'marco') {
    const m = MARCOS[v]; textoSel = -1; vista.entera = true; if (v === 'sellos' && !ajustes.centroSello) cambiar({ centroSello: ctxE.centroSujeto() });
    if (m.instantanea) { cambiar({ proporcion: 'marco' }); ajustes = recorteDe(ajustes, motor.foto.w, motor.foto.h, m.foto[0] / m.foto[1]); }
    else if (ajustes.proporcion === 'marco') { cambiar({ proporcion: '', recorte: null }); ajustes = ajustarRecorte(ajustes, motor.foto.w, motor.foto.h); }
  }
  // Elegir un color o un tipo enciende el efecto: con la cantidad en 0 parecería que no hace nada.
  if (id === 'tonoPre' && !ajustes.preexp) cambiar({ preexp: 35 });
  if (id === 'tipoFuga' && !ajustes.fuga) cambiar({ fuga: 45 });
  if (id === 'textos' && v && !medir) medir = analizar(motor.miniatura(ajustes, 256));
  if (['piel', 'ojos', 'cejas', 'labios'].includes(id) && v && !ajustes.caras && !(ajustes.trazos ?? []).some((t) => t.z !== 'sujeto') && !buscando) detectarCaras(true);
  if ((id === 'resplandor' || id === 'movimiento') && v && !(ajustes.trazos ?? []).some((t) => t.z === 'sujeto') && !(historia[punto][id])) detectarSujeto(true);
  pedir();
}
function soltar() { if (anotar()) reflejar(); }
/** El recorte que eligió la persona; null si solo está ahí para tapar las esquinas al enderezar. */
function recorteElegido() { const r = ajustes.recorte; if (!r || ajustes.proporcion) return r; const s = ajustarRecorte({ ...ajustes, recorte: null }, motor.foto.w, motor.foto.h).recorte; return s && s.every((v, i) => Math.abs(v - r[i]) < 0.004) ? null : r; }
/** Devuelve un apartado a como viene de fábrica. */
function restaurar(ids) {
  if (!motor.foto) return; const { w, h } = motor.foto, mio = ids.includes('angulo') ? recorteElegido() : null; cambiar(deFabrica(ids)); if (ids.includes('textos')) textoSel = -1;
  if (ids.some((k) => ['angulo', 'recorte'].includes(k))) { vista.entera = true; ajustes = ajustarRecorte({ ...ajustes, recorte: mio }, w, h); }
  anotar(); reflejar();
}
/** Encuadre nuevo sin esquinas vacías. */
function geometria(c) { ajustes = ajustarRecorte({ ...ajustes, ...c, recorte: recorteElegido() }, motor.foto.w, motor.foto.h); vista.entera = true; anotar(); reflejar(); }
function enderezarAuto(modo) {
  if (!motor.foto) return; const im = motor.miniatura({ ...ajustes, recorte: null, angulo: 0, perspV: 0, perspH: 0, aspecto: 0, marco: '', efecto: '', optica: '', vidrio: '', arcoiris: 0, grano: 0, movimiento: 0, niebla: 0 }, 640), r = enderezar(im, modo);
  if (!r) return avisar(modo === 'horizonte' ? 'No encuentro un horizonte claro. Prueba con la regla.' : 'No encuentro líneas verticales claras. Prueba con la regla.');
  geometria(modo === 'horizonte' ? { angulo: r.angulo } : modo === 'verticales' ? { angulo: r.angulo, perspV: r.perspV } : r);
}
/** La foto sin película ni color añadido, para medir la luz de la escena. */
const sinColor = () => (elegida(ajustes) ? { ...ajustes, ...inicio(1) } : { ...AJUSTES, ...Object.fromEntries(['giro', 'voltear', 'angulo', 'perspV', 'perspH', 'aspecto', 'recorte', 'lente', 'distorsion', 'vinLente', 'exposicion', 'reluz'].map((k) => [k, ajustes[k]])), pelicula: 'neutra', grano: 0, halo: 0 });
function balanceAuto() {
  const base = { ...sinColor(), temperatura: 0, tinte: 0 }, l = grises(motor.miniatura(base, 160)); if (!l.length) return avisar('No encuentro nada gris o blanco en la foto. Prueba con el cuentagotas.');
  const leer = (x) => mediaDe(motor.miniatura({ ...base, ...x }, 160), l), m0 = leer({}), { temperatura, tinte } = neutralizar(leer, undefined, [m0[0] * 0.2, m0[1] * 0.2]), k = Math.min(1, 45 / Math.max(1, Math.abs(temperatura)), 25 / Math.max(1, Math.abs(tinte)));      // deja algo de la luz del momento
  aplicar({ temperatura: Math.round(temperatura * k), tinte: Math.round(tinte * k) }, 'Balance automático');
}
/** Media de 3 × 3 puntos de `im` donde se ha hecho clic, de 0 a 255, o null si cae fuera. */
function muestra(im, p) {
  const m = medidas(), [x, y] = aFoto(p, m), X = Math.floor((x / m.w) * im.width), Y = Math.floor((y / m.h) * im.height); if (X < 0 || Y < 0 || X >= im.width || Y >= im.height) return null;
  const s = [0, 0, 0]; let n = 0; for (let j = Math.max(0, Y - 1); j <= Math.min(im.height - 1, Y + 1); j++) for (let i = Math.max(0, X - 1); i <= Math.min(im.width - 1, X + 1); i++) { n++; for (let k = 0; k < 3; k++) s[k] += im.data[(j * im.width + i) * 4 + k]; }
  return s.map((v) => v / n);
}
const { poner: ponerControles, sub: irASub, plegar } = crearControles($('controles'), { mover, soltar, huecos, restaurar, ver: (ids) => { vista.sin = ids; pedir(); }, alPlegar: (t, si) => { almacen.cargar('preferencias', {}).then((p) => { (p.apartados ??= {})[t] = si; almacen.guardar('preferencias'); }); refrescarMinis(0); }, alSub: (_, v) => { sub = v; if (herramienta) tomar(null); claveSobre = ''; if (!motor.foto) return; reflejar(); if (v === 'prisma') setTimeout(() => motor.foto && motor.prepararPrismas(ajustes), 60); } });
/** Cambiar de capa no cambia la foto: se comparan siempre vistas desde la misma. */
const forma = (a) => { const r = almacen.resumir(elegirCapa(a, 0)); return JSON.stringify(Object.keys(r).sort().map((k) => [k, r[k]])); }, iguales = (a, b) => a === b || forma(a) === forma(b);
let relojVista;
/** Nombre de los pasos que no se explican solos, como aplicar un preajuste. */
const etiquetas = new WeakMap();
function anotar(paso) {
  if (iguales(ajustes, historia[punto])) return false;
  if (paso) etiquetas.set(ajustes, paso);
  historia = [...historia.slice(0, punto + 1), ajustes].slice(-400); punto = historia.length - 1; recordar(); return true;
}
/** Fotos de Lightroom cuyo archivo ya lleva el revelado puesto: recordarlo lo aplicaría dos veces. */
const devueltas = new Set();
function recordar() {
  if (!archivo?.id || devueltas.has(archivo.id)) return;
  almacen.ponerReceta(archivo.id, ajustes); clearTimeout(relojVista); relojVista = setTimeout(guardarVista, 1500);
}
/** Deja en la biblioteca una copia pequeña de cómo ha quedado la foto. */
export async function guardarVista() {
  if (!relojVista) return; clearTimeout(relojVista); relojVista = 0;
  if (!archivo?.id || devueltas.has(archivo.id) || !nativo.esPrograma || !motor.foto || motor.gl.isContextLost()) return;
  const id = archivo.id, a = ajustes; mascaras.actualizar(a);
  try { const l = await aLienzo(motor, a, { lado: LADO_VISTA, capa: capaDe(a, motor.salida(a), info()) }); pedir(); await nativo.guardarVista(id, await l.convertToBlob({ type: 'image/jpeg', quality: 0.9 })); eventos.dispatchEvent(new CustomEvent('vista', { detail: id })); } catch (e) { console.error(e); }
}
function irAlPaso(i) { if (!historia[i] || i === punto) return; punto = i; ajustes = historia[punto]; recordar(); reflejar(); }
const saltar = (d) => irAlPaso(punto + d), historial = crearHistorial($('historial'), $('lista-historial'), { leer: () => ({ historia, punto, etiquetas }), ir: irAlPaso });
function reflejar() {
  const p = porId(ajustes.pelicula); ponerControles(ajustes, !p.neutra); capas.poner(ajustes);
  for (const q of cuadros) { const si = q.p === p; q.b.setAttribute('aria-checked', si); q.b.tabIndex = si ? 0 : -1; if (si && motor.foto) q.b.scrollIntoView({ block: 'nearest', inline: 'nearest' }); }
  $('peli-nombre').textContent = `${p.nombre} ${p.iso}`.trim(); $('peli-nota').textContent = p.nota; $('peli-base').textContent = p.base ? `Datos: ${p.base}.` : '';
  $('deshacer').disabled = punto === 0; $('rehacer').disabled = punto === historia.length - 1; historial.pintar(); $('restablecer').disabled = iguales(ajustes, { ...AJUSTES, lente: ajustes.lente });
  if (tiraDe === 'preajustes' || tiraDe === 'versiones') marcarPreajuste(); pedir(); refrescarMinis(); prepararIa();
}
/** Pide a la IA lo que necesiten los efectos encendidos, sin parar la interfaz. */
let preparando = null;
async function prepararIa() {
  ofrecer();
  if (motor.foto && await tenerLut(motor, ajustes)) { pedir(); refrescarMinis(); }
  if (!motor.foto || preparando || !(await mascaras.faltan(ajustes)).length || preparando) return preparando;
  const f = archivo;
  preparando = mascaras.preparar(ajustes, (si) => ocupado(si ? 'Analizando la foto…' : ''), pedir); reflejaCapas();
  try { if (await preparando && f === archivo) { reflejar(); } } catch (e) { console.error(e); } finally { preparando = null; reflejaCapas(); }
  if (f !== archivo) prepararIa();
}
/** Si un efecto encendido necesita un modelo que no está, lo ofrece una vez. Mientras, se ve una versión aproximada. */
const PARA = { distancia: 'medir las distancias de la foto', sujeto: 'separar a la persona del fondo', forma: 'que la luz siga el volumen de las caras y la ropa', objeto: 'recuperar los objetos elegidos con un clic' };
let relojOferta; function ofrecer() {
  clearTimeout(relojOferta); if (!motor.foto || !nativo.esPrograma) return;
  relojOferta = setTimeout(async () => { const l = await mascaras.ausentes(ajustes); if (l.length && visible && !exportando) await modelosIa.pedir(l, l.length > 1 ? 'ver bien este efecto' : PARA[l[0]], { insiste: false }); }, 500);
}
const reflejaCapas = () => { if (document.activeElement?.tagName !== 'INPUT' || !capas.caja.contains(document.activeElement)) capas.poner(ajustes); };
let demora;
const ocupado = (t) => {
  const q = $('ocupado'); q.textContent = t; q.hidden = !t; clearTimeout(demora);
  // Con la tarjeta gráfica llena, los modelos trabajan con el procesador y tardan bastante más.
  if (t) demora = setTimeout(() => { q.textContent = `${t} Tarda más si otros programas usan la tarjeta gráfica. Puedes seguir editando.`; }, 10000);
};

// ---- Abrir ----
let turnoFoto = 0, completa = Promise.resolve();      // termina cuando el RAW ya está a tamaño completo
function ficha() {
  const m = meta, seg = m.obturacion, n = (v) => String(v).replace('.', ',');
  const partes = [nombre, `${motor.foto.w} × ${motor.foto.h}`, [m.marca, m.modelo].filter(Boolean).join(' '), m.objetivo, m.focal && `${Math.round(m.focal)} mm`, m.apertura && `f/${n(+m.apertura.toFixed(1))}`, seg && (seg < 0.4 ? `1/${Math.round(1 / seg)} s` : `${n(+seg.toFixed(1))} s`), m.iso && `ISO ${Math.round(m.iso)}`];
  $('archivo').textContent = partes.filter(Boolean).join('  ·  ');
}
/** Abre un archivo. `base` son los ajustes de partida si la foto no tiene ya los suyos. */
export async function abrir(f, base) {
  if (!f) return false;
  if (exportando) { avisar('Espera a que termine la exportación para abrir otra foto.'); return false; }
  const titulo = f.name || 'Imagen pegada', pesada = ES_RAW.test(titulo) || ES_TIFF.test(titulo);
  if (pesada && !nativo.esPrograma) { avisar('Los RAW y TIFF se abren en el programa de Windows. Aquí, usa JPG, PNG, WebP o AVIF.'); return false; }
  const mio = ++turnoFoto, otra = f !== archivo && !(f.id && f.id === archivo?.id); if (otra) await guardarVista();
  if (pesada) avisar(`Abriendo ${titulo}…`, true);
  let l;
  try {
    l = await leerFoto(motor, f); const guardada = f.id && otra ? await almacen.receta(f.id) : null;
    if (mio !== turnoFoto) { l.img.close?.(); return false; }
    motor.cargar(l.img, l.color); mascaras.olvidar(); perfil = motor.perfil = l.perfil; meta = l.meta ?? {}; medir = null;
    if (pesada) avisar('');
    if (l.reducida) avisar(`La foto supera el tamaño que admite la tarjeta gráfica. Se trabaja a ${l.img.width} × ${l.img.height}.`);
    if (otra && archivo?.id) { historias.delete(archivo.id); historias.set(archivo.id, { historia, punto }); if (historias.size > FOTOS_CON_HISTORIA) historias.delete(historias.keys().next().value); }
    archivo = f; nombre = titulo; document.body.classList.remove('vacia');
    if (devueltas.has(f.id)) { ajustes = { ...AJUSTES, pelicula: 'neutra' }; historia = [ajustes]; punto = 0; if (otra) { vista.entera = true; herramienta = null; textoSel = -1; reflejarHerramienta(); } }
    else if (otra) { ajustes = guardada ?? { ...AJUSTES, lente: l.lente, ...base }; historia = [ajustes]; punto = 0; const h = f.id && historias.get(f.id); if (h && guardada && iguales(h.historia[h.punto], ajustes)) ({ historia, punto } = h); vista.entera = true; herramienta = null; textoSel = -1; reflejarHerramienta(); }
  } catch (e) {
    console.error(e); if (mio === turnoFoto) avisar(`No se pudo abrir «${titulo}». ${pesada ? e?.message ?? e : 'Puede estar dañado o tener un formato no compatible.'}`);
    return false;
  }
  l.img.close?.(); if (ajustes.textos) medir = analizar(motor.miniatura(ajustes, 256));
  ficha(); reflejar(); if (otra && tiraDe === 'versiones') await listarVersiones(); refrescarMinis(0); completa = l.rapida ? completar(mio, l.color) : Promise.resolve(); eventos.dispatchEvent(new CustomEvent('abierta', { detail: f })); return true;
}
/** El RAW se ve enseguida a media resolución; aquí llega el resto, sin mover la vista. */
async function completar(mio, color) {
  try {
    const f = await nativo.completarRaw(); if (mio !== turnoFoto) return void f.close();
    const k = f.w / motor.foto.w, p = motor.perfil, mr = motor.mascaras; motor.cargar(f, color); motor.perfil = p; motor.mascaras = mr; f.close();
    vista.zoom /= k; vista.x *= k; vista.y *= k; claveSobre = ''; ficha(); pedir(); refrescarMinis();
  } catch (e) { console.error(e); if (mio === turnoFoto) avisar(`Solo se pudo abrir a media resolución. ${e?.message ?? e}`); }
}
export const elegirArchivo = async () => (nativo.esPrograma ? abrir(await nativo.elegirFoto()) : $('selector').click());
$('abrir').onclick = $('abrir2').onclick = elegirArchivo;
$('selector').onchange = (e) => { const f = e.target.files[0]; if (f) abrir(f); e.target.value = ''; };
$('prueba').onclick = async () => abrir(new File([await imagenDePrueba()], 'Imagen de prueba.png'));

// ---- Exportar ----
const salida = $('salida'), bExportar = $('exportar'); let prefs = { formato: 'jpg', lado: 0, calidad: 95, datos: true, destino: '', fuerza: 2, perfil: 'srgb', firma: true, patron: PATRON, marca: { ...MARCA } };
export const opcionesSalida = () => prefs;
/** Opciones de exportación; las comparten esta sala y la biblioteca. */
export function crearOpcionesSalida(caja, titulo, hacer) {
  const guarda = () => { almacen.cargar('preferencias', {}).then((p) => { p.salida = prefs; almacen.guardar('preferencias'); }); poner(); }, k = titulo.length;
  const f = opciones('Formato', Object.entries(FORMATOS).map(([k, v]) => [k, v.nombre]), (v) => { prefs.formato = v; guarda(); }), nota = el('p', { className: 'nota' });
  const t = opciones('Lado largo', [[0, 'Completo'], [4096, '4096'], [2048, '2048'], [1080, '1080']], (v) => { prefs.lado = v; guarda(); });
  const n = opciones('Nitidez final', [['', 'No'], ...Object.entries(DESTINOS).map(([k, v]) => [k, v.nombre])], (v) => { prefs.destino = v; guarda(); }), c = opciones('Cantidad', [[1, 'Suave'], [2, 'Media'], [3, 'Alta']], (v) => { prefs.fuerza = v; guarda(); });
  n.caja.title = 'Un último toque para el tamaño elegido. Se suma a la nitidez del revelado';
  const q = deslizador({ id: `calidad-${k}`, nombre: 'Calidad', min: 50, max: 100, inicial: 95 }, (v) => { prefs.calidad = v; }, guarda), casilla = (texto, campo) => { const i = el('input', { type: 'checkbox', onchange: () => { prefs[campo] = i.checked; guarda(); } }), x = el('span', { textContent: texto }); return { i, x, caja: el('label', { className: 'casilla' }, i, x) }; };
  const d = casilla('Incluir datos de cámara, sin ubicación', 'datos'), au = casilla('', 'firma'), b = boton(titulo, hacer, 'boton principal ancho');
  const perfil = opciones('Color', Object.entries(PERFILES).map(([k, v]) => [k, v.nombre]), (v) => { prefs.perfil = v; guarda(); }), notaP = el('p', { className: 'nota' });
  // Nombre del archivo
  const patron = el('input', { className: 'campo', maxLength: 120, spellcheck: false, oninput: () => { prefs.patron = patron.value; guarda(); } }), ejemplo = el('p', { className: 'nota' }); patron.setAttribute('aria-label', 'Nombre del archivo');
  const mete = el('div', { className: 'claves' }, ...CLAVES.map(([c, t]) => el('button', { type: 'button', className: 'opcion', textContent: c, title: t, onclick: () => { const i = patron.selectionStart ?? patron.value.length, z = patron.selectionEnd ?? i; patron.setRangeText(`{${c}}`, i, z, 'end'); prefs.patron = patron.value; guarda(); patron.focus(); } })));
  // Marca de agua
  const M = () => (prefs.marca = { ...MARCA, ...prefs.marca }), muestra = el('canvas', { width: 480, height: 300, className: 'muestra-marca' }), tipo = opciones('', [['', 'No'], ['texto', 'Texto'], ['logo', 'Logo']], (v) => { M().tipo = v; if (v === 'texto' && !prefs.marca.texto) prefs.marca.texto = firmaDe.nombre || ''; guarda(); });
  const texto = el('input', { className: 'campo', maxLength: 80, placeholder: '© Tu nombre', oninput: () => { M().texto = texto.value; guarda(); } }); texto.setAttribute('aria-label', 'Texto de la marca');
  const archivo = el('input', { type: 'file', accept: 'image/png,image/webp,image/jpeg', hidden: true, onchange: async () => { const a = archivo.files[0]; archivo.value = ''; if (!a) return; try { const im = await createImageBitmap(a), e = Math.min(1, 1200 / Math.max(im.width, im.height)), l = new OffscreenCanvas(Math.max(1, Math.round(im.width * e)), Math.max(1, Math.round(im.height * e))), g = l.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(im, 0, 0, l.width, l.height); const r = new FileReader(); r.onload = () => { M().logo = r.result; guarda(); }; r.readAsDataURL(await l.convertToBlob({ type: 'image/png' })); } catch { avisar('No se puede leer esa imagen.'); } } });
  const elige = boton('Elegir logo…', () => archivo.click(), 'boton borde'), sitio = el('div', { className: 'sitios' }, ...SITIOS.map(([v, n]) => { const q = el('button', { type: 'button', title: n, onclick: () => { M().sitio = v; guarda(); } }); q.dataset.v = v; q.setAttribute('aria-label', n); q.setAttribute('role', 'radio'); return q; })); sitio.setAttribute('role', 'radiogroup'); sitio.setAttribute('aria-label', 'Dónde va la marca');
  const tam = deslizador({ id: `marca-tam-${k}`, nombre: 'Tamaño', min: 4, max: 100, inicial: 20, texto: (v) => `${v} %` }, (v) => { M().tam = v; pintaMuestra(); }, guarda), alfa = deslizador({ id: `marca-alfa-${k}`, nombre: 'Opacidad', min: 5, max: 100, inicial: 80, texto: (v) => `${v} %` }, (v) => { M().alfa = v; pintaMuestra(); }, guarda), tono = opciones('Color', [['claro', 'Claro'], ['oscuro', 'Oscuro']], (v) => { M().tono = v; guarda(); });
  let turno = 0; async function pintaMuestra() { const mio = ++turno, q = await prepararMarca(M()).catch(() => null); if (mio !== turno) return; const g = muestra.getContext('2d'), im = motor.foto && $('lienzo').width ? motor.miniatura({ ...ajustes, grano: 0 }, 480) : null; const W = (muestra.width = im?.width ?? 480), H = (muestra.height = im?.height ?? 300); if (im) g.putImageData(im, 0, 0); else { const d = g.createLinearGradient(0, 0, W, H); d.addColorStop(0, '#7f8f9c'); d.addColorStop(1, '#c9b8a2'); g.fillStyle = d; g.fillRect(0, 0, W, H); } if (q) pintarMarca(g, q, W, H); }
  const cosas = el('div', { className: 'hueco' }, muestra, texto, el('div', { className: 'fila' }, elige, archivo), el('div', { className: 'opciones' }, el('span', { textContent: 'Dónde' }), sitio), tam.caja, alfa.caja, tono.caja);
  const pliega = (t, ...x) => { const r = el('span'), q = el('details', { className: 'mas-salida' }, el('summary', {}, el('b', { textContent: t }), r), ...x); return { caja: q, r }; }, pN = pliega('Nombre', patron, mete, ejemplo), pM = pliega('Marca de agua', tipo.caja, cosas), pC = pliega('Perfil de color', perfil.caja, notaP);
  pM.caja.addEventListener('toggle', () => { if (pM.caja.open) pintaMuestra(); });
  const poner = () => {
    f.poner(prefs.formato); t.poner(prefs.lado); n.poner(prefs.destino); c.poner(prefs.fuerza); c.caja.hidden = !prefs.destino; q.poner(prefs.calidad); q.caja.hidden = !['jpg', 'webp'].includes(prefs.formato); d.i.checked = prefs.datos; nota.textContent = FORMATOS[prefs.formato].detalle;
    au.i.checked = prefs.firma; au.x.textContent = firmaDe.nombre || firmaDe.derechos ? `Firmar como ${firmaDe.nombre || firmaDe.derechos}` : 'Firmar con tu nombre'; au.caja.title = firmaDe.nombre ? 'Guarda la autoría dentro del archivo' : 'Escribe antes tu nombre en Preferencias › Autoría'; au.i.disabled = !firmaDe.nombre && !firmaDe.derechos;
    perfil.poner(prefs.perfil); notaP.textContent = PERFILES[prefs.perfil].detalle; pC.r.textContent = PERFILES[prefs.perfil].nombre;
    if (document.activeElement !== patron) patron.value = prefs.patron; const x = nombrar(prefs.patron, { original: nombre.replace(/\.[^.]+$/, '') || 'IMG_0042', pelicula: porId(peliculaDe(ajustes)).neutra ? '' : porId(peliculaDe(ajustes)).nombre, fecha: meta?.fecha || '2026-05-14', numero: 1, autor: firmaDe.nombre }); ejemplo.textContent = `${x}.${prefs.formato}`; pN.r.textContent = prefs.patron === PATRON ? '' : x;
    const m = M(); tipo.poner(m.tipo); cosas.hidden = !m.tipo; texto.hidden = tono.caja.hidden = m.tipo !== 'texto'; elige.hidden = m.tipo !== 'logo'; elige.textContent = m.logo ? 'Cambiar logo…' : 'Elegir logo…'; if (document.activeElement !== texto) texto.value = m.texto; for (const q of sitio.children) q.setAttribute('aria-checked', q.dataset.v === m.sitio); tam.poner(m.tam); alfa.poner(m.alfa); tono.poner(m.tono); pM.r.textContent = { '': 'No', texto: m.texto, logo: m.logo ? 'Logo' : 'Sin logo' }[m.tipo]; if (pM.caja.open) pintaMuestra();
  };
  caja.classList.add('de-salida'); caja.append(f.caja, nota, t.caja, n.caja, c.caja, q.caja, pN.caja, pM.caja, pC.caja, d.caja, au.caja, b); poner();
  return { async poner() { firmaDe = (await almacen.cargar('preferencias', {})).autor ?? {}; poner(); }, boton: b };
}
let firmaDe = {};
/** Lo que necesita `FORMATOS[…].hacer` según las preferencias: perfil, autoría y marca de agua incluidos. */
export async function salidaPara(m, a, capa, suMeta) {
  const agua = await prepararMarca(prefs.marca), firma = prefs.firma ? { autor: firmaDe.nombre, derechos: firmaDe.derechos } : {};
  return { lado: prefs.lado, calidad: prefs.calidad, nitidez: nitidezFinal(prefs), perfil: prefs.perfil, icc: await nativo.perfilDe(prefs.perfil), capa: conMarca(capa, agua, m.salida(a)), meta: { ...(prefs.datos ? suMeta : null), ...firma } };
}
export const nombreSalida = (original, pelicula, suMeta, numero = 1, total = 1) => `${nombrar(prefs.patron, { original: original.replace(/\.[^.]+$/, ''), pelicula: pelicula && !porId(pelicula).neutra ? porId(pelicula).nombre : '', fecha: suMeta?.fecha ?? '', numero, total, autor: firmaDe.nombre ?? '' })}.${prefs.formato}`;
const menu = crearOpcionesSalida(salida, 'Guardar foto', () => { abrirMenu(false); exportar(); });
function abrirMenu(si) { salida.hidden = !si; bExportar.setAttribute('aria-expanded', si); if (si) { menu.poner(); menu.boton.focus(); } }
bExportar.onclick = () => abrirMenu(salida.hidden);
salida.addEventListener('keydown', (e) => { if (e.key === 'Escape') { abrirMenu(false); bExportar.focus(); } });
addEventListener('pointerdown', (e) => { const m = e.target.closest('.menu'); if (!salida.hidden && !m?.contains(salida)) abrirMenu(false); if (historial.abierta() && !m?.contains($('historial')) && !e.target.closest('.mesa')) historial.abrir(false); });
/** Todo lo que tiene que estar listo antes de sacar la foto a tamaño completo. */
async function aPunto() {
  await completa; await tenerLut(motor, ajustes); await mascaras.preparar(ajustes);
  if (ajustes.ruidoIA && !motor.foto.limpia && !hayRuido() && nativo.esPrograma) { if (await modelosIa.pedir([motor.foto.lineal && !modelos.raw ? 'raw' : 'ruido'], 'limpiar el ruido al exportar')) await leerModelos(); else avisar('Se exporta sin la limpieza de ruido con IA.'); }
  if (ajustes.ruidoIA && !motor.foto.limpia && hayRuido()) await limpiarRuido((v) => { bExportar.textContent = `Ruido ${Math.round(v * 100)} %`; });
  mascaras.actualizar(ajustes);
}
/** Devuelve la foto a Lightroom. `avance(v)` va de 0 a 1. Falla con «confirmar» si sustituiría un archivo que no es una copia nueva. */
export async function devolver({ id, formato, sobre }, { confirmado = false, avance }) {
  if (exportando || !motor.foto || archivo?.id !== id) return false;
  const tope = (await almacen.cargar('preferencias', {})).partidas ?? 10, marcaPartida = await nativo.lightroom.destino(id, confirmado, tope); exportando = true; bExportar.disabled = $('abrir').disabled = true;
  try {
    await aPunto(); const perfil = formato === 'jpg' ? 'srgb' : 'adobe', x = sobre ? xmpDerecho(await nativo.lightroom.xmp(id)) : null, firma = !sobre && prefs.firma ? { autor: firmaDe.nombre, derechos: firmaDe.derechos } : {};
    const blob = await FORMATOS[formato].hacer(motor, ajustes, { lado: 0, calidad: 100, perfil, icc: await nativo.perfilDe(perfil), capa: capaDe(ajustes, motor.salida(ajustes), info()), meta: { ...meta, ...firma, marcaPartida, ...(x?.length ? { xmp: x } : {}) }, avance });
    await nativo.guardar(blob);
    // Con la foto de partida a salvo, los ajustes siguen siendo suyos y se podrá retomar otro día.
    if (sobre && !(await nativo.lightroom.aSalvo(id))) { devueltas.add(id); historias.delete(id); await almacen.ponerReceta(id, null); await nativo.guardarVista(id, null).catch(() => {}); }
    return true;
  } finally { exportando = false; bExportar.disabled = $('abrir').disabled = false; bExportar.textContent = 'Exportar'; pedir(); }
}
/** La misma foto vuelve a llegar de Lightroom: se lee otra vez del disco. */
export function deNuevo(id) { if (!devueltas.delete(id)) return; historias.delete(id); if (archivo?.id === id) archivo = null; }
export const comoLa = (a) => aplicar(vestir(ajustes, { a: aspecto(a, true) }));
export async function exportar(ext = prefs.formato) {
  if (exportando || !motor.foto) return;
  const f = FORMATOS[ext]; exportando = true;
  try {
    const blob = await nativo.guardarComo(nombreSalida(nombre, peliculaDe(ajustes), meta).replace(/\w+$/, ext), async () => {
      bExportar.disabled = $('abrir').disabled = true; await aPunto();      // un RAW se exporta siempre a tamaño completo
      return f.hacer(motor, ajustes, { ...(await salidaPara(motor, ajustes, capaDe(ajustes, motor.salida(ajustes), info()), meta)), avance: (v) => { bExportar.textContent = `${Math.round(v * 100)} %`; } });
    });
    if (blob) avisar(`Exportada en ${f.nombre} (${(blob.size / 1e6).toFixed(1).replace('.', ',')} MB).`);
  } catch (e) { console.error(e); avisar(`No se pudo exportar. ${e?.message ?? e}`); } finally { exportando = false; bExportar.disabled = $('abrir').disabled = false; bExportar.textContent = 'Exportar'; pedir(); }
}

// ---- Ratón ----
const enLienzo = (e) => { const r = lienzo.getBoundingClientRect(); return [(e.clientX - r.left) * dpr(), (e.clientY - r.top) * dpr()]; };
let gesto = null;
lienzo.addEventListener('wheel', (e) => { e.preventDefault(); if (herramienta && e.shiftKey) { ponTam(Math.min(100, Math.max(1, tamAhora() - Math.sign(e.deltaY || e.deltaX) * 3))); if (pestana === 'zonas') ctxZ.refrescar(); return pedir(); } acercar(vista.zoom * 2 ** (-e.deltaY / 400), ...enLienzo(e)); }, { passive: false });
lienzo.addEventListener('pointerdown', (e) => {
  if (!motor.foto || (e.button !== 0 && e.button !== 1)) return;
  const p = enLienzo(e), m = medidas(); lienzo.setPointerCapture(e.pointerId);
  if (e.button === 0 && !e.getModifierState('Space') && !espacio) {
    if (herramienta?.tipo === 'regla') { gesto = { t: 'regla', a: p, b: p }; return; }
    if (herramienta?.tipo === 'gris') {
      const base = sinColor(), v = muestra(motor.miniatura({ ...base, temperatura: 0, tinte: 0 }, 512), p); if (!v) return; if (Math.max(...v) > 251 || Math.max(...v) < 12) return avisar('Ese punto está quemado o es demasiado oscuro. Prueba con un gris medio.');
      const { temperatura, tinte } = neutralizar((x) => oklab(...muestra(motor.miniatura({ ...base, ...x }, 512), p).map(Math.round)).slice(1)); tomar(null); return aplicar({ temperatura, tinte });
    }
    if (herramienta?.tipo === 'piel') {
      const v = muestra(motor.miniatura({ ...ajustes, pielTono: 0, pielSat: 0, pielLuz: 0, pielIgual: 0, marco: '', grano: 0 }, 512), p); if (!v) return; const [, a, b] = oklab(...v.map(Math.round)), croma = Math.hypot(a, b), tono = Math.atan2(b, a);
      if (croma < 0.02 || Math.abs(tono - 0.92) > 0.75) return avisar('Ese color no parece piel. Toca una mejilla o la frente.'); tomar(null); return aplicar({ pielRef: [+tono.toFixed(3), +croma.toFixed(4)], ...(ajustes.pielIgual ? {} : { pielIgual: 35 }) });
    }
    if (herramienta?.tipo === 'curva') { const v = muestra(motor.miniatura({ ...ajustes, ...antesDeCurva(), marco: '' }, 512), p); if (v && curva.toma(v.map((x) => x / 255))) gesto = { t: 'curva', y: p[1] }; else if (v) avisar('La curva ya tiene 12 puntos.'); return; }
    if (pestana === 'encuadre') {
      const r = ajustes.recorte ?? [0, 0, 1, 1], [x, y] = aFoto(p, m), u = (x / m.w - r[0]) / r[2], v = (y / m.h - r[1]) / r[3], tx = (16 * dpr()) / vista.zoom / (r[2] * m.w), ty = (16 * dpr()) / vista.zoom / (r[3] * m.h);
      const asa = ASAS.find(([a, b]) => (a === 0.5 ? u > 0.1 && u < 0.9 : Math.abs(u - a) < tx) && (b === 0.5 ? v > 0.1 && v < 0.9 : Math.abs(v - b) < ty));
      if (asa || (u > 0 && v > 0 && u < 1 && v < 1)) { gesto = { t: 'recorte', asa, ini: r, x, y, m }; return; }
    }
    if (herramienta?.tipo === 'zona-punto') {
      const [x, y] = aArchivo(p), z = (ajustes.zonas ?? []).find((q) => q.id === ctxZ.elegida); if (!z || x < 0 || y < 0 || x > 1 || y > 1) return; const q = motor.mirarPunto(ajustes, x, y), v = Math.round(q.luz * 100); tomar(null);
      if (z.tipo === 'color' && Math.hypot(...q.tinte) < 0.012) avisar('Ese punto casi no tiene color: entrará también lo gris.');
      return aplicar({ zonas: ajustes.zonas.map((s) => (s === z ? { ...s, ...(z.tipo === 'color' ? { ref: q.tinte.map((t) => +t.toFixed(4)) } : { rango: [Math.max(0, v - 12), Math.min(100, v + 12), z.rango?.[2] ?? 30] }) } : s)) });
    }
    if (herramienta?.tipo === 'foco') {
      const [x, y] = aArchivo(p), q = mascaras.mapa; if (!q) return avisar('Espera a que termine el análisis de distancias.'); const u = Math.round(Math.min(1, Math.max(0, x)) * (q.w - 1)), v = Math.round(Math.min(1, Math.max(0, y)) * (q.h - 1)); tomar(null); return aplicar({ foco: +q.d[v * q.w + u].toFixed(3) });
    }
    if (herramienta?.tipo === 'negro' || herramienta?.tipo === 'blanco') {
      const [x, y] = aFoto(p, m), im = motor.miniatura({ ...ajustes, niveles: null, marco: '', grano: 0 }, 512), X = Math.round((x / m.w) * im.width), Y = Math.round((y / m.h) * im.height), t = herramienta.tipo; if (X < 0 || Y < 0 || X >= im.width || Y >= im.height) return;
      const s = [0, 0, 0]; let n = 0; for (let j = Math.max(0, Y - 1); j <= Math.min(im.height - 1, Y + 1); j++) for (let i = Math.max(0, X - 1); i <= Math.min(im.width - 1, X + 1); i++) { n++; for (let k = 0; k < 3; k++) s[k] += im.data[(j * im.width + i) * 4 + k] / 255; }
      const nv = {}; ['r', 'g', 'b'].forEach((k, i) => { const q = [...(ajustes.niveles?.[k] ?? [0, 1, 1, 0, 1])], v = +(s[i] / n).toFixed(4); if (t === 'negro') q[0] = Math.min(v, q[2] - 0.05); else q[2] = Math.max(v, q[0] + 0.05); nv[k] = q; }); tomar(null);
      return aplicar({ niveles: { ...ajustes.niveles, ...nv } });
    }
    if (!herramienta && ['efectos', 'marco', 'zonas'].includes(pestana)) {
      const [x, y] = aFoto(p, m), l = asas(mostrados(), m), R = (15 * dpr()) / vista.zoom, q = l.filter((s) => s.mueve && Math.hypot(s.x - x, s.y - y) < R).sort((a, b) => Math.hypot(a.x - x, a.y - y) - Math.hypot(b.x - x, b.y - y))[0];
      if (q) { if (q.luz != null) ctxE.elegirLuz(q.luz); gesto = { t: 'asa', q, dx: q.x - x, dy: q.y - y, m, i: l.indexOf(q) }; return; }
    }
    if (herramienta?.tipo === 'objeto') { const [x, y] = aArchivo(p); if (x >= 0 && y >= 0 && x <= 1 && y <= 1) clicObjeto(x, y, herramienta.borra !== e.altKey, herramienta.zona); return; }
    if (herramienta?.tipo === 'pincel') { const [x, y] = aArchivo(p); gesto = { t: 'trazo', q: { z: herramienta.zona, r: +radioPincel().toFixed(5), ...(herramienta.borra ? { b: 1 } : {}), p: [+x.toFixed(4), +y.toFixed(4)] }, antes: ajustes.trazos ?? [] }; cambiar({ trazos: [...gesto.antes, gesto.q] }); return pedir(); }
    if (herramienta?.tipo === 'mancha') {
      const [x, y] = aArchivo(p), { w, h } = motor.foto, L = Math.max(w, h), l = ajustes.manchas ?? [], i = l.findIndex(([a, b, r]) => Math.hypot((a - x) * w, (b - y) * h) < r * L);
      if (i >= 0) return aplicar({ manchas: l.length > 1 ? l.filter((_, k) => k !== i) : null });
      if (l.length >= 48) return avisar('Has llegado al máximo de 48 manchas.');
      const q = mascaras.parche(x, y, radioPincel()); if (q) aplicar({ manchas: [...l, q] }); return;
    }
    if (pestana === 'marco' && ajustes.textos?.libres) {
      const [x, y] = aFoto(p, m), c = sobre.getContext('2d'), i = ajustes.textos.libres.findLastIndex((t) => { const q = cajaTexto(c, t, m.w, m.h), a = (-(t.giro || 0) * Math.PI) / 180, dx = x - t.x * m.w, dy = y - t.y * m.h; return Math.abs(dx * Math.cos(a) - dy * Math.sin(a)) < q.w / 2 + 8 / vista.zoom && Math.abs(dx * Math.sin(a) + dy * Math.cos(a)) < q.h / 2 + 8 / vista.zoom; });
      textoSel = i; reflejar(); if (i >= 0) { const t = ajustes.textos.libres[i]; gesto = { t: 'texto', i, x, y, ox: t.x, oy: t.y, m }; return; }
    }
  }
  gesto = { t: 'mover' }; lienzo.classList.add('arrastra');
});
lienzo.addEventListener('pointermove', (e) => {
  if (!motor.foto) return; const p = enLienzo(e);
  if (herramienta) { cursor = p; pedir(); }
  if (!gesto || !lienzo.hasPointerCapture(e.pointerId)) return;
  if (gesto.t === 'mover') { if (vista.entera) return; vista.x -= (e.movementX * dpr()) / vista.zoom; vista.y -= (e.movementY * dpr()) / vista.zoom; pedir(); }
  if (gesto.t === 'curva') curva.sube((gesto.y - p[1]) / (320 * dpr()));
  if (gesto.t === 'regla') { gesto.b = p; claveSobre = ''; pedir(); }
  if (gesto.t === 'recorte') { const [x, y] = aFoto(p, gesto.m); moverRecorte(gesto.ini, gesto.asa, (x - gesto.x) / gesto.m.w, (y - gesto.y) / gesto.m.h); }
  if (gesto.t === 'trazo') { const [x, y] = aArchivo(p), q = gesto.q.p, { w, h } = motor.foto; if (Math.hypot((x - q.at(-2)) * w, (y - q.at(-1)) * h) < gesto.q.r * Math.max(w, h) * 0.18) return; gesto.q = { ...gesto.q, p: [...q, +x.toFixed(4), +y.toFixed(4)] }; cambiar({ trazos: [...gesto.antes, gesto.q] }); pedir(); }
  if (gesto.t === 'asa') { const [x, y] = aFoto(p, gesto.m); cambiar(gesto.q.mueve(x + gesto.dx, y + gesto.dy)); clearTimeout(relojLento); relojLento = setTimeout(() => ponerControles(ajustes, !porId(ajustes.pelicula).neutra), 60); pedir(); }
  if (gesto.t === 'texto') { const [x, y] = aFoto(p, gesto.m), l = ajustes.textos.libres.map((t, i) => (i === gesto.i ? { ...t, x: Math.min(1, Math.max(0, gesto.ox + (x - gesto.x) / gesto.m.w)), y: Math.min(1, Math.max(0, gesto.oy + (y - gesto.y) / gesto.m.h)) } : t)); cambiar({ textos: { ...ajustes.textos, libres: l } }); pedir(); }
});
lienzo.addEventListener('lostpointercapture', () => { lienzo.classList.remove('arrastra'); const g = gesto; gesto = null; if (g?.t === 'curva') curva.deja(); if (g?.t === 'regla') { const dx = g.b[0] - g.a[0], dy = g.b[1] - g.a[1]; tomar(null); if (Math.hypot(dx, dy) > 30 * dpr()) geometria({ angulo: conRegla(ajustes.angulo, dx, dy) }); return; } if (g && g.t !== 'mover') soltar(); });
lienzo.addEventListener('pointerleave', () => { if (cursor) { cursor = null; pedir(); } });
lienzo.addEventListener('dblclick', (e) => { if (pestana === 'efectos') { const [x, y] = aFoto(enLienzo(e)), q = asas(mostrados(), medidas()).find((s) => s.tipo === 'rombo' && Math.hypot(s.x - x, s.y - y) < (15 * dpr()) / vista.zoom); if (q) return aplicar(q.vuelve ?? { centroLente: null }); } if (!herramienta && pestana !== 'encuadre') vista.entera ? acercar(1, ...enLienzo(e)) : entera(); });
$('ajustar').onclick = entera; $('cien').onclick = () => acercar(1);

const moverCorte = (v) => { vista.corte = Math.min(1, Math.max(0, v)); pedir(); };
corte.addEventListener('pointerdown', (e) => corte.setPointerCapture(e.pointerId));
corte.addEventListener('pointermove', (e) => { if (!corte.hasPointerCapture(e.pointerId)) return; const r = lienzo.getBoundingClientRect(); moverCorte((e.clientX - r.left) / r.width); });
corte.addEventListener('keydown', (e) => { const d = { ArrowLeft: -0.02, ArrowRight: 0.02 }[e.key]; if (d) moverCorte(vista.corte + d); });
const verAntes = (si) => { if (vista.antes !== si) { vista.antes = si; $('antes').setAttribute('aria-pressed', si); pedir(); } };
const bAntes = $('antes');
bAntes.addEventListener('pointerdown', (e) => { bAntes.setPointerCapture(e.pointerId); verAntes(true); });
bAntes.addEventListener('lostpointercapture', () => verAntes(false));
bAntes.addEventListener('keydown', (e) => { if (e.key === ' ' || e.key === 'Enter') verAntes(true); });
bAntes.addEventListener('keyup', () => verAntes(false));
addEventListener('blur', () => { verAntes(false); espacio = false; });
const alternarDividir = () => { vista.dividir = !vista.dividir; $('dividir').setAttribute('aria-pressed', vista.dividir); pedir(); };
$('dividir').onclick = alternarDividir; $('deshacer').onclick = () => saltar(-1); $('rehacer').onclick = () => saltar(1);
$('restablecer').onclick = () => { vista.entera = true; textoSel = -1; aplicar({ ...AJUSTES, lente: !!perfil && ES_RAW.test(nombre) }, 'Restablecer todo'); };

// ---- Teclado (solo con esta sala a la vista) ----
let espacio = false;
export function tecla(e) {
  const k = e.key.toLowerCase();
  if (e.ctrlKey || e.metaKey) {
    if (k === 'o') { e.preventDefault(); elegirArchivo(); }
    if (!motor.foto) return;
    if (k === 'z') { e.preventDefault(); saltar(e.shiftKey ? 1 : -1); }
    if (k === 'y') { e.preventDefault(); saltar(1); }
    if (k === 'e') { e.preventDefault(); abrirMenu(true); }
    return;
  }
  if (!motor.foto || e.altKey) return;
  if (k === ' ' && e.target === lienzo) { e.preventDefault(); espacio = true; }
  if (e.repeat) return;
  if (k === 'a') verAntes(true); if (k === 'd') alternarDividir(); if (k === 't') plegarTira(!tiraPlegada); if (k === 'j') alternarAvisos(); if (k === 'h') historial.abrir(!historial.abierta()); if (k === 'o' && pestana === 'zonas') ctxZ.ver(!verZona); if (k === '0') entera(); if (k === '1') acercar(1);
  if (k === 'escape') { if (herramienta) tomar(null); else if (historial.abierta()) historial.abrir(false); }
}
addEventListener('keyup', (e) => { if (e.key.toLowerCase() === 'a') verAntes(false); if (e.key === ' ') espacio = false; });

// Si Windows reinicia el controlador gráfico, se reconstruye todo sin perder los ajustes.
lienzo.addEventListener('webglcontextlost', (e) => { e.preventDefault(); avisar('La tarjeta gráfica se ha reiniciado. Recuperando la foto…', true); });
lienzo.addEventListener('webglcontextrestored', async () => { motor.iniciar(); mascaras.olvidar(); if (archivo) await abrir(archivo); avisar(''); });

export function mostrar(si) { visible = si; if (si) { claveSobre = ''; pedir(); refrescarMinis(); } else { cancelAnimationFrame(pendiente); pendiente = 0; guardarVista(); } }
export const ajustesActuales = () => ajustes;
/** Aplica desde fuera (por ejemplo, al pegar un revelado en la biblioteca). */
export const ponerAjustes = (a) => aplicar(a);
export async function iniciar() {
  await cargarPeliculas(); const p = await almacen.cargar('preferencias', {}); prefs = { ...prefs, ...p.salida }; firmaDe = p.autor ?? {}; if (!FORMATOS[prefs.formato]) prefs.formato = 'jpg'; if (!PERFILES[prefs.perfil]) prefs.perfil = 'srgb'; plegar(p.apartados); capas.plegar(p.apartados?.Capas === false); irASub('efectos', 'lente'); plegarTira(!!p.tiraPlegada, false); ponerAncho(p.anchoPanel); await prepararTira(p); irA('pelicula'); reflejar();
}
/** Abre una pestaña del panel y, dentro, el apartado que se pida. Lo usa la ayuda. */
export function llevarA(hoja, sub, seccion) { irA(hoja); if (sub) irASub(hoja, sub); if (seccion) plegar({ [seccion]: true }); }
export const medicion = { autoRevelar, enderezarAuto, balanceAuto, curva, restaurar, irASub, limpiarRuido, aplicarPreajuste, verTira, plegarTira, asas: () => asas(mostrados(), medidas()), herramienta: () => herramienta, motor, vista, mascaras, irA, mover, soltar, detectarCaras, detectarSujeto, completa: () => completa, ajustes: () => ajustes, poner: (a) => aplicar(a), tomar, FORMATOS, EFECTOS, dibujar, perfil: () => perfil, meta: () => meta, info };
