import { Motor, AJUSTES, cargarPeliculas, preparada } from './motor/motor.js';
import { PELICULAS, porId } from './motor/peliculas.js';
import { codificar, decodificar, aEscena, deCamara, revelar, revelarDatos } from './motor/curva.js';
import { FORMATOS } from './motor/exportar.js';
import { crearControles } from './controles.js';
import { ES_RAW, ES_TIFF, esAmplio, exposicionBase } from './entrada.js';
import * as nativo from './nativo.js';
import { imagenDePrueba } from './prueba.js';

const $ = (id) => document.getElementById(id);
const lienzo = $('lienzo'), mesa = $('mesa'), corte = $('corte');

let ajustes = { ...AJUSTES };
let historia = [ajustes], punto = 0;
let archivo = null, nombre = '', nombreArchivo = '';
let motor, relojAviso;
try { motor = new Motor(lienzo); await cargarPeliculas(); } catch (e) { avisar(e.message, true); throw e; }

// ---- Avisos ----
function avisar(texto, fijo = false) {
  const a = $('aviso');
  a.textContent = texto; a.hidden = !texto;
  clearTimeout(relojAviso);
  if (texto && !fijo) relojAviso = setTimeout(() => { a.hidden = true; }, 6000);
}

// ---- Vista ----
const vista = { zoom: 1, x: 0, y: 0, entera: true, antes: false, dividir: false, corte: 0.5 };
const dpr = () => window.devicePixelRatio || 1;

function encajar() {
  const { w, h } = motor.foto, m = 24 * dpr();
  vista.zoom = Math.min((lienzo.width - 2 * m) / w, (lienzo.height - 2 * m) / h, 1);
  vista.x = w / 2; vista.y = h / 2;
}
function limitar() {
  const { w, h } = motor.foto;
  const eje = (c, foto, sitio) => {
    const medio = sitio / vista.zoom / 2;
    return foto <= medio * 2 ? foto / 2 : Math.min(foto - medio, Math.max(medio, c));
  };
  vista.x = eje(vista.x, w, lienzo.width); vista.y = eje(vista.y, h, lienzo.height);
}
function acercar(zoom, px = lienzo.width / 2, py = lienzo.height / 2) {
  if (!motor.foto) return;
  const { w, h } = motor.foto;
  const minimo = Math.min((lienzo.width * 0.5) / w, (lienzo.height * 0.5) / h, 1);
  const z = Math.min(8, Math.max(minimo, zoom));
  const dx = px - lienzo.width / 2, dy = py - lienzo.height / 2;
  vista.x += dx / vista.zoom - dx / z; vista.y += dy / vista.zoom - dy / z;
  vista.zoom = z; vista.entera = false;
  pedir();
}
const entera = () => { vista.entera = true; pedir(); };

let pendiente = 0;
function pedir() { pendiente ||= requestAnimationFrame(dibujar); }
function dibujar() {
  pendiente = 0;
  if (!motor.foto || motor.gl.isContextLost()) return;
  if (vista.entera) encajar(); else limitar();
  const x0 = Math.round(vista.x * vista.zoom - lienzo.width / 2);
  const y0 = Math.round(vista.y * vista.zoom - lienzo.height / 2);
  const cx = Math.round(vista.corte * lienzo.width);
  motor.pintar(ajustes, {
    paso: 1 / vista.zoom, desp: [x0, y0],
    corte: vista.antes ? 1e9 : vista.dividir ? cx : -1,
  });
  corte.hidden = !vista.dividir || vista.antes;
  corte.style.left = `${vista.corte * 100}%`;
  corte.setAttribute('aria-valuenow', Math.round(vista.corte * 100));
  $('zoom').textContent = `${Math.round(vista.zoom * 100)} %`;
}

new ResizeObserver(([e]) => {
  const t = e.devicePixelContentBoxSize?.[0];
  const w = t ? t.inlineSize : Math.round(e.contentRect.width * dpr());
  const h = t ? t.blockSize : Math.round(e.contentRect.height * dpr());
  if (!w || !h) return;
  lienzo.width = w; lienzo.height = h;
  cancelAnimationFrame(pendiente); dibujar();       // en el mismo cuadro, sin parpadeo
}).observe(lienzo);

// ---- Tira de películas ----
const grupos = [['Con datos reales', (p) => p.datos], ['A ojo', (p) => !p.datos && !p.neutra]];
const cuadros = PELICULAS.map((p, i) => {
  const grupo = grupos.find(([, es]) => es(p) && !es(PELICULAS[i - 1]));
  if (grupo) $('tira').append(Object.assign(document.createElement('span'), { className: 'separa', textContent: grupo[0] }));
  const b = document.createElement('button');
  b.type = 'button'; b.className = 'cuadro'; b.title = p.base ? `${p.nota}\nDatos: ${p.base}` : p.nota;
  b.setAttribute('role', 'radio');
  const c = document.createElement('canvas'), s = document.createElement('span');
  s.append(Object.assign(document.createElement('b'), { textContent: p.nombre, style: 'font-weight:400' }), p.iso);
  b.append(c, s);
  b.addEventListener('click', () => elegir(p.id));
  $('tira').append(b);
  return { p, b, c };
});
$('tira').addEventListener('keydown', (e) => {
  const d = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
  if (!d) return;
  e.preventDefault();
  const i = cuadros.findIndex((q) => q.p.id === ajustes.pelicula);
  const q = cuadros[(i + d + cuadros.length) % cuadros.length];
  elegir(q.p.id); q.b.focus();
});
function elegir(id) {
  if (id === ajustes.pelicula) return;
  ajustes = { ...ajustes, pelicula: id };
  anotar(); reflejar();
}

// Miniaturas e histograma: esperan a que sueltes el control para no quitarle fluidez a la foto.
let relojMini, turno = 0;
function refrescarMinis(espera = 140) {
  clearTimeout(relojMini);
  relojMini = setTimeout(async () => {
    const mio = ++turno;
    if (!motor.foto || motor.gl.isContextLost()) return;
    grafico(motor.miniatura(ajustes, 256));
    for (const { p, c } of cuadros) {
      const img = motor.miniatura({ ...ajustes, pelicula: p.id, grano: 0, intensidad: 100 }, 264);
      c.width = img.width; c.height = img.height;
      c.getContext('2d').putImageData(img, 0, 0);
      await new Promise((r) => setTimeout(r));
      if (mio !== turno) return;
    }
  }, espera);
}

// ---- Histograma y curva de la película ----
function grafico(img) {
  const c = $('grafico'), w = (c.width = c.clientWidth * dpr()), h = (c.height = c.clientHeight * dpr());
  const g = c.getContext('2d');
  const n = 128, cubos = [0, 1, 2].map(() => new Float32Array(n));
  for (let i = 0; i < img.data.length; i += 4) for (let k = 0; k < 3; k++) cubos[k][img.data[i + k] >> 1]++;
  const techo = Math.max(...cubos.flatMap((b) => [...b.slice(2, -2)].sort((a, z) => z - a).slice(3, 4))) * 1.15 || 1;
  const color = ['#c4453f', '#4a9a52', '#4470c8'];
  g.globalCompositeOperation = 'screen';
  cubos.forEach((b, k) => {
    g.fillStyle = color[k]; g.globalAlpha = 0.55;
    g.beginPath(); g.moveTo(0, h);
    b.forEach((v, i) => g.lineTo((i / (n - 1)) * w, h - Math.min(1, v / techo) * h * 0.92));
    g.lineTo(w, h); g.fill();
  });
  const datos = porId(ajustes.pelicula).datos, p = preparada(ajustes.pelicula);
  g.globalAlpha = 1; g.lineWidth = 1.5 * dpr();
  ['#ff8d86', '#8fdc96', '#8fb2ff'].forEach((col, k) => {
    g.strokeStyle = col; g.beginPath();
    for (let i = 0; i <= 96; i++) {
      const x = (datos ? deCamara : aEscena)(decodificar(i / 96)) * 2 ** ajustes.exposicion;
      const y = codificar((datos ? revelarDatos : revelar)(p, [x, x, x], ajustes.copia)[k]);
      g.lineTo((i / 96) * w, h - y * (h - 2 * dpr()) - dpr());
    }
    g.stroke();
  });
}

// ---- Ajustes e historial ----
const ponerControles = crearControles($('controles'), {
  mover(id, v) { ajustes = { ...ajustes, [id]: v }; pedir(); },
  soltar() { if (anotar()) reflejar(); },
});
const iguales = (a, b) => Object.keys(AJUSTES).every((k) => a[k] === b[k]);
function anotar() {
  if (iguales(ajustes, historia[punto])) return false;
  historia = [...historia.slice(0, punto + 1), ajustes]; punto++;
  return true;
}
function saltar(d) {
  if (!historia[punto + d]) return;
  punto += d; ajustes = historia[punto]; reflejar();
}
function reflejar() {
  const p = porId(ajustes.pelicula);
  ponerControles(ajustes, !p.neutra);
  for (const q of cuadros) {
    const si = q.p === p;
    q.b.setAttribute('aria-checked', si); q.b.tabIndex = si ? 0 : -1;
    if (si && motor.foto) q.b.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }
  $('peli-nombre').textContent = `${p.nombre} ${p.iso}`.trim();
  $('peli-nota').textContent = p.nota;
  $('peli-base').textContent = p.base ? `Datos: ${p.base}.` : '';
  $('deshacer').disabled = punto === 0;
  $('rehacer').disabled = punto === historia.length - 1;
  $('restablecer').disabled = iguales(ajustes, { ...AJUSTES, pelicula: ajustes.pelicula });
  pedir(); refrescarMinis();
}

// ---- Abrir ----
let turnoFoto = 0;                // cada foto abierta invalida lo que quede pendiente de la anterior
let completa = Promise.resolve(); // termina cuando el RAW ya está a tamaño completo

async function leerFoto(blob, titulo) {
  if (ES_RAW.test(titulo)) {
    const f = await nativo.abrirRaw(blob);
    return { img: f, color: { espacio: 'rec2020', curva: 'srgb', lineal: true, base: await exposicionBase(f) }, rapida: true };
  }
  if (ES_TIFF.test(titulo)) {
    const f = await nativo.abrirTiff(blob);
    return { img: f, color: { espacio: 'rec2020', curva: f.curva } };
  }
  if (nativo.esPrograma) blob = await nativo.leer(blob);
  const espacio = await esAmplio(blob) ? 'p3' : 'srgb';
  let img = await createImageBitmap(blob, { imageOrientation: 'from-image', premultiplyAlpha: 'none' });
  const lado = Math.max(img.width, img.height);
  if (lado > motor.maximo) {
    const k = motor.maximo / lado, grande = img;
    img = await createImageBitmap(grande, { resizeWidth: Math.floor(grande.width * k), resizeHeight: Math.floor(grande.height * k), resizeQuality: 'high' });
    grande.close();
    avisar(`La foto supera el tamaño que admite la tarjeta gráfica. Se trabaja a ${img.width} × ${img.height}.`);
  }
  return { img, color: { espacio } };
}

function ficha(titulo, f) {
  const seg = f.obturacion, partes = [titulo, `${motor.foto.w} × ${motor.foto.h}`, f.camara, f.objetivo,
    f.focal && `${Math.round(f.focal)} mm`, f.apertura && `f/${+f.apertura.toFixed(1)}`,
    seg && (seg < 0.4 ? `1/${Math.round(1 / seg)} s` : `${+seg.toFixed(1)} s`), f.iso && `ISO ${Math.round(f.iso)}`];
  $('archivo').textContent = partes.filter(Boolean).join('  ·  ');
}

async function abrir(blob, titulo) {
  if (!blob) return;
  if (exportando) return avisar('Espera a que termine la exportación para abrir otra foto.');
  const pesada = ES_RAW.test(titulo) || ES_TIFF.test(titulo);
  if (pesada && !nativo.esPrograma) return avisar('Los RAW y TIFF se abren en el programa de Windows. Aquí, usa JPG, PNG, WebP o AVIF.');
  const mio = ++turnoFoto;
  if (pesada) avisar(`Abriendo ${titulo}…`, true);
  let f;
  try {
    f = await leerFoto(blob, titulo);
    if (mio !== turnoFoto) return void f.img.close?.();
    motor.cargar(f.img, f.color);
    if (pesada) avisar('');
  } catch (e) {
    console.error(e);
    if (mio === turnoFoto) avisar(`No se pudo abrir «${titulo}». ${pesada ? e?.message ?? e : 'Puede estar dañado o tener un formato no compatible.'}`);
    return;
  }
  ficha(titulo, f.img);
  f.img.close?.();
  const nueva = blob !== archivo;
  archivo = blob; nombreArchivo = titulo; nombre = titulo.replace(/\.[^.]+$/, '');
  document.body.classList.remove('vacia');
  if (nueva) {
    ajustes = { ...AJUSTES, pelicula: ajustes.pelicula };
    historia = [ajustes]; punto = 0; vista.entera = true;
  }
  reflejar(); refrescarMinis(0);
  completa = f.rapida ? completar(mio, titulo, f.color) : Promise.resolve();
}

/** El RAW se ve enseguida a media resolución; aquí llega el resto, sin mover la vista. */
async function completar(mio, titulo, color) {
  try {
    const f = await nativo.completarRaw();
    if (mio !== turnoFoto) return void f.close();
    const k = f.w / motor.foto.w;
    motor.cargar(f, color);
    f.close();
    vista.zoom /= k; vista.x *= k; vista.y *= k;
    ficha(titulo, f);
    pedir(); refrescarMinis();
  } catch (e) {
    console.error(e);
    if (mio === turnoFoto) avisar(`Solo se pudo abrir a media resolución. ${e?.message ?? e}`);
  }
}
const abrirArchivo = (f) => f && abrir(f, f.name);
const elegirArchivo = async () => (nativo.esPrograma ? abrirArchivo(await nativo.elegirFoto()) : $('selector').click());
$('abrir').onclick = $('abrir2').onclick = elegirArchivo;
$('selector').onchange = (e) => { const f = e.target.files[0]; if (f) abrir(f, f.name); e.target.value = ''; };
$('prueba').onclick = async () => abrir(await imagenDePrueba(), 'Imagen de prueba');
if (nativo.esPrograma) {
  nativo.alSoltar((si) => document.body.classList.toggle('suelta', si), abrirArchivo);
  nativo.fotoInicial().then(abrirArchivo);      // «Abrir con» desde Windows
}
addEventListener('dragover', (e) => { e.preventDefault(); document.body.classList.add('suelta'); });
addEventListener('dragleave', (e) => { if (!e.relatedTarget) document.body.classList.remove('suelta'); });
addEventListener('drop', (e) => {
  e.preventDefault(); document.body.classList.remove('suelta');
  const f = e.dataTransfer.files[0]; if (f) abrir(f, f.name);
});
addEventListener('paste', (e) => { const f = e.clipboardData.files[0]; if (f) abrir(f, f.name || 'Imagen pegada'); });

// ---- Exportar ----
const menu = $('formatos'), bExportar = $('exportar');
let exportando = false;
function abrirMenu(si) {
  menu.hidden = !si; bExportar.setAttribute('aria-expanded', si);
  if (si) menu.querySelector('button').focus();
}
for (const [ext, f] of Object.entries(FORMATOS)) {
  const b = document.createElement('button');
  b.type = 'button'; b.setAttribute('role', 'menuitem');
  b.append(f.nombre, Object.assign(document.createElement('span'), { textContent: f.detalle }));
  b.onclick = () => { abrirMenu(false); exportar(ext); };
  menu.append(b);
}
menu.addEventListener('keydown', (e) => {
  const d = { ArrowDown: 1, ArrowUp: -1 }[e.key], b = [...menu.children];
  if (d) { e.preventDefault(); b[(b.indexOf(document.activeElement) + d + b.length) % b.length].focus(); }
  if (e.key === 'Escape') { abrirMenu(false); bExportar.focus(); }
});
bExportar.onclick = () => abrirMenu(menu.hidden);
addEventListener('pointerdown', (e) => { if (!menu.hidden && !e.target.closest('.menu')) abrirMenu(false); });

async function exportar(ext) {
  if (exportando || !motor.foto) return;
  const p = porId(ajustes.pelicula), sugerido = `${nombre} - ${p.nombre}.${ext}`;
  if (nativo.esPrograma && !await nativo.elegirDestino(sugerido, ext)) return;
  exportando = true; bExportar.disabled = $('abrir').disabled = true;
  try {
    await completa;      // un RAW se exporta siempre a tamaño completo
    const blob = await FORMATOS[ext].hacer(motor, ajustes, (f) => { bExportar.textContent = `${Math.round(f * 100)} %`; });
    if (nativo.esPrograma) await nativo.guardar(blob);
    else {
      const url = URL.createObjectURL(blob);
      Object.assign(document.createElement('a'), { href: url, download: sugerido }).click();
      setTimeout(() => URL.revokeObjectURL(url), 60000);
    }
    avisar(`Exportada a tamaño completo en ${FORMATOS[ext].nombre} (${(blob.size / 1e6).toFixed(1).replace('.', ',')} MB).`);
  } catch (e) {
    console.error(e);
    avisar(`No se pudo exportar. ${e?.message ?? e}`);
  } finally {
    exportando = false; bExportar.disabled = $('abrir').disabled = false; bExportar.textContent = 'Exportar'; pedir();
  }
}

// ---- Ratón ----
const enLienzo = (e) => { const r = lienzo.getBoundingClientRect(); return [(e.clientX - r.left) * dpr(), (e.clientY - r.top) * dpr()]; };
lienzo.addEventListener('wheel', (e) => { e.preventDefault(); acercar(vista.zoom * 2 ** (-e.deltaY / 400), ...enLienzo(e)); }, { passive: false });
lienzo.addEventListener('pointerdown', (e) => { if (e.button === 0) { lienzo.setPointerCapture(e.pointerId); lienzo.classList.add('arrastra'); } });
lienzo.addEventListener('pointermove', (e) => {
  if (!lienzo.hasPointerCapture(e.pointerId) || !motor.foto || (!e.movementX && !e.movementY)) return;
  if (vista.entera) return;
  vista.x -= (e.movementX * dpr()) / vista.zoom; vista.y -= (e.movementY * dpr()) / vista.zoom; pedir();
});
lienzo.addEventListener('lostpointercapture', () => lienzo.classList.remove('arrastra'));
lienzo.addEventListener('dblclick', (e) => (vista.entera ? acercar(1, ...enLienzo(e)) : entera()));
$('ajustar').onclick = entera;
$('cien').onclick = () => acercar(1);

const moverCorte = (v) => { vista.corte = Math.min(1, Math.max(0, v)); pedir(); };
corte.addEventListener('pointerdown', (e) => corte.setPointerCapture(e.pointerId));
corte.addEventListener('pointermove', (e) => {
  if (!corte.hasPointerCapture(e.pointerId)) return;
  const r = mesa.getBoundingClientRect(); moverCorte((e.clientX - r.left) / r.width);
});
corte.addEventListener('keydown', (e) => { const d = { ArrowLeft: -0.02, ArrowRight: 0.02 }[e.key]; if (d) moverCorte(vista.corte + d); });

const verAntes = (si) => { if (vista.antes !== si) { vista.antes = si; $('antes').setAttribute('aria-pressed', si); pedir(); } };
const bAntes = $('antes');
bAntes.addEventListener('pointerdown', (e) => { bAntes.setPointerCapture(e.pointerId); verAntes(true); });
bAntes.addEventListener('lostpointercapture', () => verAntes(false));
bAntes.addEventListener('keydown', (e) => { if (e.key === ' ' || e.key === 'Enter') verAntes(true); });
bAntes.addEventListener('keyup', () => verAntes(false));
addEventListener('blur', () => verAntes(false));
const alternarDividir = () => { vista.dividir = !vista.dividir; $('dividir').setAttribute('aria-pressed', vista.dividir); pedir(); };
$('dividir').onclick = alternarDividir;

$('deshacer').onclick = () => saltar(-1);
$('rehacer').onclick = () => saltar(1);
$('restablecer').onclick = () => { ajustes = { ...AJUSTES, pelicula: ajustes.pelicula }; anotar(); reflejar(); };

// ---- Teclado ----
addEventListener('keydown', (e) => {
  const k = e.key.toLowerCase();
  if (e.ctrlKey || e.metaKey) {
    if (k === 'o') { e.preventDefault(); elegirArchivo(); }
    if (!motor.foto) return;
    if (k === 'z') { e.preventDefault(); saltar(e.shiftKey ? 1 : -1); }
    if (k === 'y') { e.preventDefault(); saltar(1); }
    if (k === 'e') { e.preventDefault(); abrirMenu(true); }
    return;
  }
  if (!motor.foto || e.altKey || e.repeat) return;
  if (k === 'a') verAntes(true);
  if (k === 'd') alternarDividir();
  if (k === '0') entera();
  if (k === '1') acercar(1);
});
addEventListener('keyup', (e) => { if (e.key.toLowerCase() === 'a') verAntes(false); });

// Si Windows reinicia el controlador gráfico, se reconstruye todo sin perder los ajustes.
lienzo.addEventListener('webglcontextlost', (e) => { e.preventDefault(); avisar('La tarjeta gráfica se ha reiniciado. Recuperando la foto…', true); });
lienzo.addEventListener('webglcontextrestored', async () => { motor.iniciar(); if (archivo) await abrir(archivo, nombreArchivo); $('aviso').hidden = true; });

reflejar();
if (new URLSearchParams(location.search).has('medir')) window.__medir = { motor, vista, completa: () => completa, abrir, ajustes: () => ajustes, poner: (a) => { ajustes = { ...ajustes, ...a }; anotar(); reflejar(); }, FORMATOS };
