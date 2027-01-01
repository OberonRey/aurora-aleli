// Marcos, rótulos y textos. Se dibujan con vectores: nítidos a cualquier tamaño, en pantalla y al exportar.
import { peliculaDe } from './motor/capas.js';
import { MARCOS } from './motor/marco.js';
import { porId } from './motor/peliculas.js';

/** Azar repetible: la misma semilla da siempre el mismo dibujo. */
export const azar = (s) => { let t = (s * 2654435761) >>> 0; return () => { t = (t + 0x6d2b79f5) >>> 0; let r = Math.imul(t ^ (t >>> 15), 1 | t); r = (r + Math.imul(r ^ (r >>> 7), 61 | r)) ^ r; return ((r ^ (r >>> 14)) >>> 0) / 4294967296; }; };

export const PAREJAS = [
  { nombre: 'Editorial', t: '"Sitka Banner", Georgia, serif', pt: 400, d: 'Bahnschrift, "Segoe UI", sans-serif', caja: 'n', esp: -0.02 },
  { nombre: 'Cartel', t: 'Bahnschrift, Impact, sans-serif', pt: 700, anchura: 'condensed', d: 'Bahnschrift, sans-serif', caja: 'M', esp: -0.01 },
  { nombre: 'Clásica', t: '"Palatino Linotype", Palatino, serif', pt: 400, d: '"Palatino Linotype", serif', caja: 'n', esp: 0, cursiva: true },
  { nombre: 'Suiza', t: '"Segoe UI Variable Display", "Segoe UI", sans-serif', pt: 700, d: '"Segoe UI", sans-serif', caja: 'n', esp: -0.03 },
  { nombre: 'Cuaderno', t: '"Ink Free", "Segoe Print", cursive', pt: 400, d: 'Consolas, monospace', caja: 'n', esp: 0 },
  { nombre: 'Cine', t: 'Bahnschrift, sans-serif', pt: 300, d: 'Bahnschrift, sans-serif', caja: 'M', esp: 0.32 },
];
export const FUENTES = ['Bahnschrift', 'Segoe UI', 'Georgia', 'Palatino Linotype', 'Sitka Banner', 'Constantia', 'Times New Roman', 'Impact', 'Consolas', 'Segoe Print', 'Segoe Script', 'Ink Free'];

// Dónde puede ir una composición: caja en fracciones de la foto, alineación y tamaño del título.
const SITIOS = [
  { x: 0.06, y: 0.64, w: 0.62, h: 0.30, al: 'left', tam: 0.115, v: 'fin' },
  { x: 0.06, y: 0.06, w: 0.62, h: 0.30, al: 'left', tam: 0.115, v: 'ini' },
  { x: 0.10, y: 0.34, w: 0.80, h: 0.32, al: 'center', tam: 0.13, v: 'medio' },
  { x: 0.32, y: 0.64, w: 0.62, h: 0.30, al: 'right', tam: 0.105, v: 'fin' },
  { x: 0.05, y: 0.05, w: 0.90, h: 0.26, al: 'center', tam: 0.19, v: 'ini' },
  { x: 0.05, y: 0.70, w: 0.90, h: 0.25, al: 'center', tam: 0.17, v: 'fin' },
  { x: 0.06, y: 0.40, w: 0.34, h: 0.40, al: 'left', tam: 0.075, v: 'medio' },
  { x: 0.60, y: 0.08, w: 0.34, h: 0.40, al: 'left', tam: 0.075, v: 'ini' },
];

/** Resume la foto en una rejilla de luz y detalle, para elegir dónde se lee mejor un texto. */
export function analizar(img) {
  const n = 12, c = Array.from({ length: n * n }, () => ({ s: 0, q: 0, k: 0 }));
  for (let y = 0; y < img.height; y++) for (let x = 0; x < img.width; x++) {
    const i = (y * img.width + x) * 4, l = (0.2126 * img.data[i] + 0.7152 * img.data[i + 1] + 0.0722 * img.data[i + 2]) / 255;
    const q = c[Math.floor((y / img.height) * n) * n + Math.floor((x / img.width) * n)]; q.s += l; q.q += l * l; q.k++;
  }
  const luz = c.map((q) => q.s / q.k), ruido = c.map((q) => Math.sqrt(Math.max(0, q.q / q.k - (q.s / q.k) ** 2)));
  return ({ x, y, w, h }) => {
    let l = 0, r = 0, k = 0, min = 1, max = 0, pico = 0;
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      if (i / n >= x + w || (i + 1) / n <= x || j / n >= y + h || (j + 1) / n <= y) continue;
      const v = luz[j * n + i]; l += v; r += ruido[j * n + i]; pico = Math.max(pico, ruido[j * n + i]); k++; min = Math.min(min, v); max = Math.max(max, v);
    }
    return { luz: l / k, lio: r / k + (max - min) * 0.5 + pico * 1.6 };
  };
}
const fuente = (cur, peso, px, familia, ancho) => `${cur ? 'italic ' : ''}${peso} ${ancho ? `${ancho} ` : ''}${px}px ${familia}`;

function parrafo(c, texto, ancho) {
  const lineas = [];
  for (const bloque of texto.split('\n')) {
    let l = '';
    for (const p of bloque.split(' ')) { const q = l ? `${l} ${p}` : p; if (l && c.measureText(q).width > ancho) { lineas.push(l); l = p; } else l = q; }
    lineas.push(l);
  }
  return lineas;
}

/** Composición con título, subtítulo y nota. La semilla elige sitio, tipografías y detalles. */
export function componer(c, t, w, h, medir) {
  if (!t.titulo && !t.subtitulo && !t.nota) return;
  const r = azar(t.semilla ?? 1), corto = Math.min(w, h);
  const orden = SITIOS.map((s) => ({ s, p: (medir ? medir(s).lio : 0.2) + r() * 0.42 })).sort((a, b) => a.p - b.p);
  const s = orden[0].s, f = t.pareja != null && t.pareja !== '' ? PAREJAS[t.pareja] : PAREJAS[Math.floor(r() * PAREJAS.length)];
  const claro = medir ? medir(s).luz : 0.3, color = t.color || (claro > 0.56 ? '#141414' : '#ffffff');
  const x0 = s.x * w, y0 = s.y * h, W = s.w * w, H = s.h * h, k = (t.escala ?? 100) / 100, may = (q) => (f.caja === 'M' ? q.toLocaleUpperCase('es') : q);
  const filete = r() < 0.5, x = s.al === 'left' ? x0 : s.al === 'right' ? x0 + W : x0 + W / 2;
  c.save();
  c.fillStyle = c.strokeStyle = color; c.textAlign = s.al; c.textBaseline = 'alphabetic';
  if (!t.color) { c.shadowColor = color === '#ffffff' ? 'rgba(0,0,0,.35)' : 'rgba(255,255,255,.35)'; c.shadowBlur = corto * 0.02 * Math.abs(c.getTransform().a); }
  let px = s.tam * w * k; const titulo = may(t.titulo ?? '');
  const pon = () => { c.font = fuente(f.cursiva, f.pt, px, f.t, f.anchura); c.letterSpacing = `${f.esp * px}px`; };
  pon();
  let lineas = titulo ? parrafo(c, titulo, W) : [];
  for (let i = 0; i < 30 && lineas.length && (lineas.length * px * 1.02 > H * 0.74 || Math.max(...lineas.map((l) => c.measureText(l).width)) > W); i++) { px *= 0.93; pon(); lineas = parrafo(c, titulo, W); }
  const d = Math.max(corto * 0.021 * k, Math.min(px * 0.3, corto * 0.034 * k)), alto = lineas.length * px * 1.02 + (t.subtitulo ? d * 1.9 : 0) + (t.nota ? d * 1.5 : 0) + (filete ? d * 1.1 : 0);
  let y = s.v === 'ini' ? y0 : s.v === 'fin' ? y0 + H - alto : y0 + (H - alto) / 2;
  const chica = (q, m = 1) => { c.font = fuente(false, 400, d * m, f.d); c.letterSpacing = `${(f.caja === 'M' ? 0.12 : 0.02) * d}px`; c.fillText(may(q), x, y); };
  if (t.nota) { y += d; chica(t.nota, 0.82); y += d * 0.5; }
  if (filete) { const l = s.al === 'center' ? W * 0.12 : W; c.lineWidth = Math.max(corto * 0.0012, 0.5); c.beginPath(); const a = s.al === 'left' ? x : s.al === 'right' ? x - l : x - l / 2; c.moveTo(a, y + d * 0.35); c.lineTo(a + l, y + d * 0.35); c.stroke(); y += d * 1.1; }
  pon(); for (const l of lineas) { y += px * 0.86; c.fillText(l, x, y); y += px * 0.16; }
  if (t.subtitulo) { y += d * 1.35; chica(t.subtitulo); }
  c.restore();
}
export function textoLibre(c, t, w, h) {
  const px = (t.tam / 100) * Math.min(w, h);
  c.save(); c.translate(t.x * w, t.y * h); c.rotate(((t.giro || 0) * Math.PI) / 180);
  c.font = fuente(false, t.peso ?? 400, px, `"${t.fuente}", sans-serif`); c.fillStyle = t.color; c.textAlign = 'center'; c.textBaseline = 'middle';
  t.texto.split('\n').forEach((l, i, q) => c.fillText(l, 0, (i - (q.length - 1) / 2) * px * 1.15));
  c.restore();
}
/** Caja de un texto suelto en píxeles de la foto, para seleccionarlo con el ratón. */
export function cajaTexto(c, t, w, h) {
  const px = (t.tam / 100) * Math.min(w, h), l = t.texto.split('\n');
  c.save(); c.font = fuente(false, t.peso ?? 400, px, `"${t.fuente}", sans-serif`); const W = Math.max(...l.map((q) => c.measureText(q).width)); c.restore();
  return { x: t.x * w - W / 2, y: t.y * h - (l.length * px * 1.15) / 2, w: W, h: l.length * px * 1.15 };
}

// ---- Marcos ----
function anillo(c, m, dentro) { c.beginPath(); c.rect(0, 0, m.W, m.H); dentro(); c.fill('evenodd'); }
const hueco = (c, m) => anillo(c, m, () => c.rect(m.x, m.y, m.w, m.h));

function irregular(c, m, r, mella, radio) {
  // Contorno interior con pequeñas mellas, como el portanegativos limado a mano.
  const lados = [[m.x, m.y, 1, 0, m.w, 0, 1], [m.x + m.w, m.y, 0, 1, m.h, -1, 0], [m.x + m.w, m.y + m.h, -1, 0, m.w, 0, -1], [m.x, m.y + m.h, 0, -1, m.h, 1, 0]];
  const paso = Math.min(m.w, m.h) / 90;
  let primero = true;
  for (const [x, y, dx, dy, l, nx, ny] of lados) {
    let v = 0; const n = Math.round(l / paso), f = r() * 9;
    for (let i = 0; i <= n; i++) {
      const s = (i / n) * l, esquina = Math.max(0, 1 - Math.min(s, l - s) / radio);
      v = v * 0.72 + (r() - 0.5) * 0.55;
      const e = mella * (0.55 + 0.35 * Math.sin(i * 0.11 + f) + v * 0.6) + radio * 0.42 * esquina * esquina;
      const X = x + dx * s + nx * e, Y = y + dy * s + ny * e;
      if (primero) { c.moveTo(X, Y); primero = false; } else c.lineTo(X, Y);
    }
  }
  c.closePath();
}

function tira(c, m, a, info) {
  const ancho = m.w >= m.h, L = ancho ? m.W : m.H, A = ancho ? m.H : m.W, k = Math.min(m.w, m.h) / 24;    // k: píxeles por milímetro
  c.fillStyle = '#0c0a08'; hueco(c, m);
  c.save();
  if (!ancho) { c.translate(m.W, 0); c.rotate(Math.PI / 2); }
  c.fillStyle = '#f3efe6';
  const n = Math.floor(L / (4.75 * k)), ini = (L - (n - 1) * 4.75 * k) / 2;
  for (let i = 0; i < n; i++) for (const y of [2.0 * k + 0.35 * k, A - 2.0 * k - 0.35 * k - 1.98 * k + 0.35 * k]) {
    c.beginPath(); c.roundRect(ini + i * 4.75 * k - 1.4 * k, y, 2.8 * k, 1.98 * k, 0.5 * k); c.fill();
  }
  const p = porId(peliculaDe(a)), num = (a.semillaFuga * 7) % 36 + 1;
  c.fillStyle = '#e9973c'; c.font = `600 ${1.35 * k}px Bahnschrift, sans-serif`; c.textBaseline = 'middle'; c.letterSpacing = `${0.12 * k}px`;
  const rotulo = (a.rotulo || `AURORA ${p.nombre} ${p.iso}`).toLocaleUpperCase('es');
  c.textAlign = 'left'; c.fillText(rotulo, 3 * k, 1.12 * k); const trasRotulo = Math.max(L * 0.56, 3 * k + c.measureText(rotulo).width + 2 * k); if (trasRotulo < L - 5 * k) c.fillText(`▸ ${num}`, trasRotulo, 1.12 * k);
  c.fillText(`${num}`, 4 * k, A - 0.95 * k); c.fillText(`▸ ${num}A`, L * 0.52, A - 0.95 * k);
  const r = azar(a.semillaFuga + 5); let x = L * 0.70;                      // código de barras del borde
  while (x < L - 4 * k) { const b = (0.16 + 0.32 * r()) * k; if (r() > 0.42) c.fillRect(x, A - 1.5 * k, b, 1.0 * k); x += b; }
  c.restore();
}
function medio(c, m, a) {
  const r = azar(a.semillaFuga + 3), k = Math.min(m.w, m.h) / 56, ancho = m.w >= m.h;
  c.fillStyle = '#0a0908'; anillo(c, m, () => irregular(c, m, r, 0.28 * k, 1.4 * k));
  const L = ancho ? m.W : m.H, A = ancho ? m.H : m.W, p = porId(peliculaDe(a)), num = (a.semillaFuga % 12) + 1;
  c.save(); if (!ancho) { c.translate(m.W, 0); c.rotate(Math.PI / 2); }
  c.fillStyle = '#e6a04c'; c.font = `600 ${2.0 * k}px Bahnschrift, sans-serif`; c.textBaseline = 'middle'; c.letterSpacing = `${0.25 * k}px`;
  const rotulo = (a.rotulo || `AURORA ${p.nombre} ${p.iso}`).toLocaleUpperCase('es'), fin = 6 * k + c.measureText(rotulo).width + 3 * k; c.fillText(rotulo, 6 * k, 1.9 * k);
  if (fin < L * 0.72) c.fillText(`${num}`, Math.max(L * 0.5, fin), 1.9 * k); if (fin < L * 0.78) c.fillText(`▸ ${num}A`, L * 0.78, 1.9 * k); c.fillText(`${num}`, L * 0.3, A - 1.9 * k);
  for (let i = 0; i < 3; i++) { const x = L - (6 + i * 3) * k; c.beginPath(); c.moveTo(x, A - 2.8 * k); c.lineTo(x + 1.8 * k, A - 1.9 * k); c.lineTo(x, A - 1.0 * k); c.fill(); }
  c.restore();
}
function instantanea(c, m, a) {
  const g = c.createLinearGradient(0, 0, m.W * 0.3, m.H); g.addColorStop(0, '#f7f5ef'); g.addColorStop(0.6, '#f1eee6'); g.addColorStop(1, '#ebe7de');
  c.fillStyle = g; hueco(c, m);
  const k = m.w / 79, s = 0.9 * k;
  // La foto queda un poco hundida bajo el papel, con las esquinas apenas redondeadas.
  c.save(); c.beginPath(); c.rect(m.x, m.y, m.w, m.h); c.clip();
  for (const [x0, y0, x1, y1, o] of [[m.x, m.y, m.x, m.y + s, .38], [m.x, m.y, m.x + s, m.y, .26], [m.x + m.w, m.y, m.x + m.w - s, m.y, .20], [m.x, m.y + m.h, m.x, m.y + m.h - s, .14]]) {
    const q = c.createLinearGradient(x0, y0, x1, y1); q.addColorStop(0, `rgba(20,16,10,${o})`); q.addColorStop(1, 'rgba(20,16,10,0)'); c.fillStyle = q; c.fillRect(m.x, m.y, m.w, m.h);
  }
  c.fillStyle = '#f2efe7'; c.beginPath(); c.rect(m.x, m.y, m.w, m.h); c.roundRect(m.x, m.y, m.w, m.h, 0.9 * k); c.fill('evenodd');
  c.restore();
  if (a.rotulo) {
    const alto = m.H - m.y - m.h; let px = alto * 0.36;
    c.fillStyle = '#2c2f3a'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = `${px}px "Segoe Print", "Ink Free", cursive`;
    const w = c.measureText(a.rotulo).width; if (w > m.w * 0.94) c.font = `${(px *= (m.w * 0.94) / w)}px "Segoe Print", "Ink Free", cursive`;
    c.save(); c.translate(m.W / 2, m.y + m.h + alto * 0.48); c.rotate(-0.012); c.fillText(a.rotulo, 0, 0); c.restore();
  }
}
function paspartu(c, m, a, claro) {
  c.fillStyle = claro ? '#fbfaf7' : '#0f0f0f'; hueco(c, m);
  const l = Math.max(m.w, m.h) * 0.0014;
  c.strokeStyle = claro ? '#cfccc4' : '#333'; c.lineWidth = l; c.strokeRect(m.x - l / 2, m.y - l / 2, m.w + l, m.h + l);
  if (a.rotulo) { c.fillStyle = claro ? '#333' : '#cfcfcf'; c.font = `${m.y * 0.24}px Bahnschrift, sans-serif`; c.letterSpacing = `${m.y * 0.03}px`; c.textBaseline = 'middle'; c.fillText(a.rotulo, m.x, m.H - m.y / 2); }
}
function sello(c, m, a) {
  const k = Math.min(m.W, m.H), r = k * 0.0125, sep = r * 3.0, aire = r * 1.4;
  c.fillStyle = '#cfccc5'; hueco(c, m);
  const camino = () => {
    c.beginPath(); c.rect(aire, aire, m.W - 2 * aire, m.H - 2 * aire);
  };
  c.save(); c.beginPath(); c.rect(0, 0, m.W, m.H); c.rect(m.x, m.y, m.w, m.h); c.clip('evenodd');
  c.shadowColor = 'rgba(0,0,0,.28)'; c.shadowBlur = r * 1.2 * Math.abs(c.getTransform().a || c.getTransform().b); c.shadowOffsetY = r * 0.3 * Math.abs(c.getTransform().d); c.fillStyle = '#fbf9f2'; camino(); c.fill();
  c.shadowColor = 'transparent'; c.fillStyle = '#cfccc5';
  const W = m.W - 2 * aire, H = m.H - 2 * aire, nx = Math.round(W / sep), ny = Math.round(H / sep);
  for (let i = 0; i <= nx; i++) for (const y of [aire, aire + H]) { c.beginPath(); c.arc(aire + (i / nx) * W, y, r, 0, 7); c.fill(); }
  for (let i = 0; i <= ny; i++) for (const x of [aire, aire + W]) { c.beginPath(); c.arc(x, aire + (i / ny) * H, r, 0, 7); c.fill(); }
  c.restore();
  if (a.rotulo) { const px = k * 0.045; c.fillStyle = '#fff'; c.shadowColor = 'rgba(0,0,0,.4)'; c.shadowBlur = px * 0.2; c.font = `600 ${px}px Bahnschrift, sans-serif`; c.textBaseline = 'alphabetic'; c.fillText(a.rotulo.toLocaleUpperCase('es'), m.x + px * 0.6, m.y + m.h - px * 0.7); }
}

// ---- Sellos recortados ----
/** Contorno de un sello centrado en el origen, metido `i` hacia dentro. Cada lado es una lista de puntos. */
function contorno(forma, w, h, i = 0) {
  if (forma === 'redondo' || forma === 'ovalado') return [Array.from({ length: 181 }, (_, k) => { const t = (k / 180) * Math.PI * 2; return [Math.cos(t) * (w / 2 - i), Math.sin(t) * (h / 2 - i)]; })];
  let p = [[-w / 2 + i, -h / 2 + i], [w / 2 - i, -h / 2 + i], [w / 2 - i, h / 2 - i], [-w / 2 + i, h / 2 - i]];
  if (forma === 'triangular') { const l = Math.hypot(w / 2, h), radio = (w * h) / (w + 2 * l), k = 1 - i / radio, cy = h / 2 - radio; p = [[0, -h / 2], [w / 2, h / 2], [-w / 2, h / 2]].map(([x, y]) => [x * k, cy + (y - cy) * k]); }
  return p.map((a, j) => [a, p[(j + 1) % p.length]]);
}
const trazar = (c, lados) => { c.beginPath(); lados.flat().forEach(([x, y], k) => (k ? c.lineTo(x, y) : c.moveTo(x, y))); c.closePath(); };
/** Sitio, medida y giro de cada sello en una foto de w × h. */
export function colocarSellos(a, w, h) {
  const n = a.numSellos, pr = { apaisado: 1.28, vertical: 0.78, cuadrado: 1, redondo: 1, ovalado: 0.8, triangular: 1.15 }[a.formaSello] ?? 1, r = azar(a.semillaFuga * 31 + 7); let mejor = null;
  for (let col = 1; col <= n; col++) { const fil = Math.ceil(n / col), lado = Math.min(w / col / pr, h / fil); if (!mejor || lado > mejor.lado) mejor = { col, fil, lado }; }
  const { col, fil, lado } = mejor, al = lado * (n > 1 ? 0.55 + 0.37 * (a.tamSello / 100) : 0.92 * (a.tamSello / 100)), an = al * pr;
  return Array.from({ length: n }, (_, i) => { const f = Math.floor(i / col), suyos = f === fil - 1 ? n - f * col : col, g = (r() - 0.5) * 0.11; let x = (((i % col) + 0.5 + (col - suyos) / 2) * w) / col, y = ((f + 0.5) * h) / fil; if (n === 1 && a.centroSello) { x = a.centroSello[0] * w; y = a.centroSello[1] * h; } return { x, y, w: an, h: al, g }; });
}
function sellos(c, m, a) {
  const M = c.getTransform(), l = colocarSellos(a, m.w, m.h), z = Math.hypot(M.a, M.b);
  // Margen alrededor del bloque: sin él, la sombra de lo que cae fuera se corta en la junta al exportar.
  const P = Math.ceil(Math.max(...l.map((q) => q.h)) * 0.021 * 8 * z) + 2, W = c.canvas.width + 2 * P, H = c.canvas.height + 2 * P;
  const papel = new OffscreenCanvas(W, H), p = papel.getContext('2d'); p.setTransform(M.a, M.b, M.c, M.d, M.e + P, M.f + P); p.translate(m.x, m.y); p.fillStyle = a.papelSello; p.fillRect(0, 0, m.w, m.h);
  for (const q of l) {
    const r = q.h * 0.021, borde = r * 3.1, fuera = contorno(a.formaSello, q.w, q.h), dentro = contorno(a.formaSello, q.w, q.h, borde), en = (g) => { g.translate(q.x, q.y); g.rotate(q.g); };
    const hoja = new OffscreenCanvas(W, H), s = hoja.getContext('2d'); s.setTransform(p.getTransform()); en(s); s.fillStyle = '#fbf9f2'; trazar(s, fuera); s.fill(); s.globalCompositeOperation = 'destination-out';
    for (const lado of fuera) { const tramos = lado.slice(1).map((b, i) => Math.hypot(b[0] - lado[i][0], b[1] - lado[i][1])), largo = tramos.reduce((x, y) => x + y, 0), n = Math.max(3, Math.round(largo / (r * 2.75))); let i = 0, lleva = 0; for (let k = 0; k <= n; k++) { const d = (k / n) * largo; while (i < tramos.length - 1 && lleva + tramos[i] < d) lleva += tramos[i++]; const t = (d - lleva) / tramos[i], [x0, y0] = lado[i], [x1, y1] = lado[i + 1]; s.beginPath(); s.arc(x0 + (x1 - x0) * t, y0 + (y1 - y0) * t, r, 0, 7); s.fill(); } }
    p.save(); p.setTransform(1, 0, 0, 1, 0, 0); p.shadowColor = 'rgba(30,22,12,.42)'; p.shadowBlur = r * 2.6 * z; p.shadowOffsetY = r * 0.8 * z; p.drawImage(hoja, 0, 0); p.restore();
    p.save(); en(p); p.globalCompositeOperation = 'destination-out'; trazar(p, dentro); p.fill(); p.restore();
  }
  c.save(); c.setTransform(1, 0, 0, 1, 0, 0); c.drawImage(papel, -P, -P); c.restore();
}

const MES = ['ENE', 'FEB', 'MAR', 'ABR', 'MAY', 'JUN', 'JUL', 'AGO', 'SEP', 'OCT', 'NOV', 'DIC'], dos = (n) => String(n).padStart(2, '0');
function fechado(c, m, a, fecha) {
  const f = fecha ? new Date(fecha) : new Date(), k = Math.min(m.w, m.h);
  c.save(); c.translate(m.x, m.y);
  if (a.efecto === 'vhs') {
    const px = k * 0.058; c.font = `700 ${px}px Consolas, monospace`; c.fillStyle = '#f2f2ee'; c.shadowColor = 'rgba(0,0,0,.65)'; c.shadowOffsetX = c.shadowOffsetY = px * 0.06 * Math.abs(c.getTransform().a); c.textBaseline = 'top';
    c.fillText('PLAY ►', k * 0.07, k * 0.07);
    c.fillText(`${dos(f.getHours())}:${dos(f.getMinutes())}`, k * 0.07, m.h - k * 0.20); c.fillText(`${dos(f.getDate())} ${MES[f.getMonth()]} ${f.getFullYear()}`, k * 0.07, m.h - k * 0.13);
  } else {
    const px = k * 0.045; c.font = `700 ${px}px Consolas, monospace`; c.fillStyle = '#ff9a3c'; c.shadowColor = 'rgba(255,70,0,.8)'; c.shadowBlur = px * 0.35 * Math.abs(c.getTransform().a); c.textAlign = 'right';
    c.fillText(`${dos(f.getFullYear() % 100)} ${dos(f.getMonth() + 1)} ${dos(f.getDate())}`, m.w - k * 0.06, m.h - k * 0.06);
  }
  c.restore();
}

export const hayCapa = (a) => !!(a.marco || a.textos || (a.fechaEfecto && ['vhs', 'digicam'].includes(a.efecto)));
/** Dibuja todo en píxeles de la foto acabada; quien llama fija la escala y el desplazamiento. */
export function dibujarCapa(c, a, m, { medir, fecha } = {}) {
  c.save();
  if (a.marco === 'escaneo') { const r = azar(a.semillaFuga + 1); c.fillStyle = '#090807'; anillo(c, m, () => irregular(c, m, r, Math.min(m.w, m.h) * 0.006, Math.min(m.w, m.h) * 0.022)); }
  else if (a.marco === 'tira') tira(c, m, a);
  else if (a.marco === 'medio') medio(c, m, a);
  else if (MARCOS[a.marco]?.instantanea) instantanea(c, m, a);
  else if (a.marco === 'blanco' || a.marco === 'negro') paspartu(c, m, a, a.marco === 'blanco');
  else if (a.marco === 'sello') sello(c, m, a);
  else if (a.marco === 'sellos') sellos(c, m, a);
  c.restore();
  if (a.fechaEfecto && ['vhs', 'digicam'].includes(a.efecto)) fechado(c, m, a, fecha);
  if (a.textos) {
    c.save(); c.beginPath(); c.rect(m.x, m.y, m.w, m.h); c.clip(); c.translate(m.x, m.y);
    if (a.textos.comp) componer(c, a.textos.comp, m.w, m.h, medir);
    for (const t of a.textos.libres ?? []) textoLibre(c, t, m.w, m.h);
    c.restore();
  }
}
/** Función que el motor llama en cada bloque de la exportación. */
export const capaDe = (a, m, info) => (hayCapa(a) ? (x, y, w, h, escala) => {
  const l = new OffscreenCanvas(w, h), c = l.getContext('2d');
  c.setTransform(escala, 0, 0, escala, -x, -y); dibujarCapa(c, a, m, info); return l;
} : undefined);
