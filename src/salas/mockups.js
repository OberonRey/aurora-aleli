// Mockups: tu foto colocada en escenas dibujadas aquí mismo. No hay plantillas de terceros.
import * as nativo from '../nativo.js';
import * as almacen from '../almacen.js';
import { deslizador, el, opciones } from '../controles.js';
import { FUENTES, azar } from '../capa.js';
import { elegirFotos } from './biblioteca.js';

const ALTO = 2400;   // alto en píxeles de la escena al exportar
const PAREDES = [['#e7e4df', 'Cal'], ['#cfd3d2', 'Niebla'], ['#b9b3a7', 'Lino'], ['#8d9a8c', 'Salvia'], ['#6d7480', 'Pizarra'], ['#2f3133', 'Carbón'], ['#a9654c', 'Barro']];
const mezcla = (a, b, t) => { const p = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)), x = p(a), y = p(b); return `rgb(${x.map((v, i) => Math.round(v + (y[i] - v) * t))})`; };
const cubrir = (c, img, x, y, w, h, ox = 0.5, oy = 0.5) => { if (!img) { c.fillStyle = '#b8b8b8'; c.fillRect(x, y, w, h); return; } const k = Math.max(w / img.width, h / img.height), sw = w / k, sh = h / k; c.imageSmoothingQuality = 'high'; c.drawImage(img, (img.width - sw) * ox, (img.height - sh) * oy, sw, sh, x, y, w, h); };
const prop = (img, d = 1.5) => (img ? img.width / img.height : d);
const caja = (c, x, y, w, h, r = 0) => { c.beginPath(); c.roundRect(x, y, w, h, r); };
/** Sombra blanda en varias capas: contacto, media y ambiente. */
function sombra(c, camino, capas) { for (const [dy, b, a, dx = 0] of capas) { c.save(); c.shadowColor = `rgba(18,16,14,${a})`; c.shadowBlur = b * c.getTransform().a; c.shadowOffsetX = dx * c.getTransform().a; c.shadowOffsetY = dy * c.getTransform().a; c.fillStyle = '#000'; camino(); c.fill(); c.restore(); } }
let granoPared;
function pared(c, W, H, color, luz) {
  c.fillStyle = color; c.fillRect(0, 0, W, H);
  const g = c.createLinearGradient(0, 0, W, H * 0.9); g.addColorStop(0, `rgba(255,252,244,${0.34 * luz})`); g.addColorStop(0.5, 'rgba(255,255,255,0)'); g.addColorStop(1, `rgba(20,18,24,${0.30 * luz})`); c.fillStyle = g; c.fillRect(0, 0, W, H);
  if (!granoPared) { granoPared = new OffscreenCanvas(256, 256); const x = granoPared.getContext('2d'), d = x.createImageData(256, 256), r = azar(3); for (let i = 0; i < d.data.length; i += 4) { const v = r() * 255; d.data[i] = d.data[i + 1] = d.data[i + 2] = v; d.data[i + 3] = 11; } x.putImageData(d, 0, 0); }
  c.fillStyle = c.createPattern(granoPared, 'repeat'); c.fillRect(0, 0, W, H);
}
/** Luz de ventana en diagonal sobre la escena. */
function ventana(c, W, H, fuerza) {
  if (!fuerza) return; c.save(); c.globalCompositeOperation = 'soft-light'; c.filter = `blur(${H * 0.012 * c.getTransform().a}px)`; c.transform(1, 0.34, -0.36, 1, W * 0.2, -H * 0.16); c.fillStyle = `rgba(255,244,220,${0.85 * fuerza})`;
  for (let i = 0; i < 3; i++) for (let j = 0; j < 4; j++) c.fillRect(W * (0.10 + i * 0.17), H * (0.02 + j * 0.25), W * 0.155, H * 0.232); c.restore();
}
/** Dibuja `pinta` (w × h) en un cuadrilátero con perspectiva, por franjas finas. */
function enPerspectiva(c, w, h, [a, b, d, e], pinta) {
  const l = new OffscreenCanvas(Math.round(w), Math.round(h)), k = l.getContext('2d'); pinta(k, w, h); const N = 160;
  const hl = Math.hypot(a[0] - e[0], a[1] - e[1]), hr = Math.hypot(b[0] - d[0], b[1] - d[1]);
  for (let i = 0; i < N; i++) {
    const f = (t) => (t * hl) / (t * hl + (1 - t) * hr), u0 = i / N, u1 = Math.min(1, (i + 1.6) / N), s0 = 1 - f(1 - u0), s1 = 1 - f(1 - u1), P = (p, q, t) => [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t], A = P(a, b, u0), B = P(a, b, u1), D = P(e, d, u0), sw = (s1 - s0) * w;
    c.save(); c.transform((B[0] - A[0]) / sw, (B[1] - A[1]) / sw, (D[0] - A[0]) / h, (D[1] - A[1]) / h, A[0], A[1]); c.drawImage(l, s0 * w, 0, sw, h, 0, 0, sw, h); c.restore();
  }
}

const ESCENAS = {
  cuadro: { nombre: 'Cuadro en la pared', fotos: 1, prop: 4 / 3, pinta(c, W, H, o) {
    pared(c, W, H, o.pared, 1); const r = prop(o.imgs[0]), A = H * 0.56 * (o.tam / 100), w = Math.min(W * 0.72, A * Math.sqrt(r) * 1.1), h = w / r, p = Math.min(w, h) * 0.13 * (o.margen / 100), m = Math.min(w, h) * 0.03, x = (W - w) / 2, y = H * 0.44 - h / 2, X = x - p - m, Y = y - p - m, Wt = w + 2 * (p + m), Ht = h + 2 * (p + m);
    const madera = { roble: ['#c49b6c', '#8f6a42'], negro: ['#2b2a29', '#121212'], blanco: ['#f6f5f2', '#cfccc6'], nogal: ['#6b4630', '#3f281a'] }[o.marco];
    sombra(c, () => caja(c, X, Y, Wt, Ht, 2), [[H * 0.045, H * 0.07, 0.30, H * 0.025], [H * 0.012, H * 0.018, 0.32, H * 0.008], [2, 5, 0.4]]);
    const g = c.createLinearGradient(X, Y, X + Wt, Y + Ht); g.addColorStop(0, madera[0]); g.addColorStop(1, madera[1]); c.fillStyle = g; c.fillRect(X, Y, Wt, Ht);
    // ingletes y bisel
    c.strokeStyle = 'rgba(0,0,0,.22)'; c.lineWidth = Math.max(1, m * 0.05); for (const [a, b, d, e] of [[X, Y, 1, 1], [X + Wt, Y, -1, 1], [X, Y + Ht, 1, -1], [X + Wt, Y + Ht, -1, -1]]) { c.beginPath(); c.moveTo(a, b); c.lineTo(a + d * m, b + e * m); c.stroke(); } c.fillStyle = 'rgba(255,255,255,.22)'; c.fillRect(X, Y, Wt, m * 0.12);
    c.fillStyle = '#f7f5f0'; c.fillRect(X + m, Y + m, Wt - 2 * m, Ht - 2 * m); c.save(); c.beginPath(); c.rect(X + m, Y + m, Wt - 2 * m, Ht - 2 * m); c.clip(); c.shadowColor = 'rgba(0,0,0,.42)'; c.shadowBlur = m * 0.9 * c.getTransform().a; c.shadowOffsetY = m * 0.35 * c.getTransform().a; c.strokeStyle = '#000'; c.lineWidth = m; c.strokeRect(X + m / 2, Y + m / 2, Wt - m, Ht - m); c.restore();
    cubrir(c, o.imgs[0], x, y, w, h); c.strokeStyle = 'rgba(0,0,0,.18)'; c.lineWidth = m * 0.06; c.strokeRect(x, y, w, h);
    c.save(); c.beginPath(); c.rect(X + m, Y + m, Wt - 2 * m, Ht - 2 * m); c.clip(); const v = c.createLinearGradient(X, Y, X + Wt, Y + Ht); v.addColorStop(0.12, 'rgba(255,255,255,0)'); v.addColorStop(0.2, 'rgba(255,255,255,.07)'); v.addColorStop(0.36, 'rgba(255,255,255,.05)'); v.addColorStop(0.37, 'rgba(255,255,255,0)'); c.fillStyle = v; c.fillRect(X, Y, Wt, Ht); c.restore();
    ventana(c, W, H, o.ventana / 100);
  }, usa: ['pared', 'marco', 'tam', 'margen', 'ventana'] },
  cartel: { nombre: 'Lámina colgada', fotos: 1, prop: 4 / 5, pinta(c, W, H, o) {
    pared(c, W, H, o.pared, 1); const r = Math.min(1.1, prop(o.imgs[0], 0.75)), h = Math.min(H * 0.66 * (o.tam / 100), (W * 0.78) / r), w = h * r, x = (W - w) / 2, y = (H - h) / 2 + H * 0.03, b = h * 0.024;
    c.strokeStyle = 'rgba(60,55,50,.75)'; c.lineWidth = H * 0.0014; c.beginPath(); c.moveTo(x + w * 0.04, y - b / 2); c.lineTo(W / 2, y - h * 0.15); c.lineTo(x + w * 0.96, y - b / 2); c.stroke(); c.fillStyle = '#5c5a57'; c.beginPath(); c.arc(W / 2, y - h * 0.15, H * 0.0035, 0, 7); c.fill();
    sombra(c, () => { c.beginPath(); c.moveTo(x, y); c.lineTo(x + w, y); c.lineTo(x + w, y + h); c.quadraticCurveTo(W / 2, y + h + b * 0.4, x, y + h); }, [[H * 0.03, H * 0.05, 0.26, H * 0.015], [H * 0.006, H * 0.012, 0.28, H * 0.004]]);
    c.fillStyle = '#faf8f4'; c.fillRect(x, y, w, h); const m = w * 0.06 * (o.margen / 100); cubrir(c, o.imgs[0], x + m, y + m, w - 2 * m, h - 2 * m);
    const s = c.createLinearGradient(x, 0, x + w, 0); s.addColorStop(0, 'rgba(0,0,0,.10)'); s.addColorStop(0.18, 'rgba(255,255,255,.08)'); s.addColorStop(0.55, 'rgba(0,0,0,.03)'); s.addColorStop(1, 'rgba(0,0,0,.12)'); c.fillStyle = s; c.fillRect(x, y, w, h);
    for (const q of [y - b / 2, y + h - b / 2]) { sombra(c, () => caja(c, x - w * 0.02, q, w * 1.04, b, b * 0.2), [[b * 0.5, b * 0.8, 0.4]]); const g = c.createLinearGradient(0, q, 0, q + b); g.addColorStop(0, '#d6b184'); g.addColorStop(0.5, '#b88d5e'); g.addColorStop(1, '#83603c'); c.fillStyle = g; caja(c, x - w * 0.02, q, w * 1.04, b, b * 0.2); c.fill(); }
    ventana(c, W, H, o.ventana / 100);
  }, usa: ['pared', 'tam', 'margen', 'ventana'] },
  copias: { nombre: 'Copias en la mesa', fotos: 5, prop: 3 / 2, pinta(c, W, H, o) {
    pared(c, W, H, o.pared, 0.7); const r = azar(o.semilla), n = Math.max(1, o.imgs.length), sitios = [[0.27, 0.34, -7], [0.71, 0.31, 6], [0.30, 0.73, 5], [0.72, 0.72, -5], [0.5, 0.52, -2]].slice(-Math.max(1, n));
    sitios.forEach(([u, v, a], i) => { const img = o.imgs[i], q = prop(img), l = H * 0.48 * (o.tam / 100) * (n === 1 ? 1.4 : 1), w = q >= 1 ? l : l * q, h = q >= 1 ? l / q : l, m = l * 0.05; c.save(); c.translate(W * (n === 1 ? 0.5 : u + (r() - 0.5) * 0.05), H * (n === 1 ? 0.5 : v + (r() - 0.5) * 0.05)); c.rotate(((a + (r() - 0.5) * 6) * Math.PI) / 180);
      sombra(c, () => caja(c, -w / 2 - m, -h / 2 - m, w + 2 * m, h + 2 * m), [[H * 0.014, H * 0.026, 0.30, H * 0.008], [2, 4, 0.35]]); c.fillStyle = '#fbfaf7'; c.fillRect(-w / 2 - m, -h / 2 - m, w + 2 * m, h + 2 * m); cubrir(c, img, -w / 2, -h / 2, w, h); const g = c.createLinearGradient(-w / 2, -h / 2, w / 2, h / 2); g.addColorStop(0, 'rgba(255,255,255,.12)'); g.addColorStop(0.5, 'rgba(255,255,255,0)'); g.addColorStop(1, 'rgba(0,0,0,.10)'); c.fillStyle = g; c.fillRect(-w / 2 - m, -h / 2 - m, w + 2 * m, h + 2 * m); c.restore(); });
    ventana(c, W, H, o.ventana / 100);
  }, usa: ['pared', 'tam', 'ventana', 'semilla'] },
  movil: { nombre: 'Teléfono', fotos: 1, prop: 1, pinta(c, W, H, o) {
    pared(c, W, H, o.pared, 0.9); const h = H * 0.78 * (o.tam / 100), w = h * 0.485, x = (W - w) / 2, y = (H - h) / 2, r = w * 0.145, b = w * 0.032;
    sombra(c, () => caja(c, x, y, w, h, r), [[H * 0.05, H * 0.08, 0.34, H * 0.02], [H * 0.012, H * 0.02, 0.35]]); const g = c.createLinearGradient(x, y, x + w, y); g.addColorStop(0, '#8d8f92'); g.addColorStop(0.06, '#3a3b3d'); g.addColorStop(0.94, '#2c2d2f'); g.addColorStop(1, '#77797c'); c.fillStyle = g; caja(c, x, y, w, h, r); c.fill(); c.fillStyle = '#060606'; caja(c, x + b * 0.35, y + b * 0.35, w - b * 0.7, h - b * 0.7, r - b * 0.35); c.fill();
    c.save(); caja(c, x + b, y + b, w - 2 * b, h - 2 * b, r - b); c.clip();
    if (o.pantalla === 'publicacion') { c.fillStyle = '#fff'; c.fillRect(x, y, w, h); const u = w / 100, iw = w - 2 * b, ih = iw / Math.max(0.8, Math.min(1.91, prop(o.imgs[0], 1))), iy = y + h * 0.135 + u * 13; c.fillStyle = '#d9d9d9'; c.beginPath(); c.arc(x + b + u * 9, iy - u * 7.5, u * 4.6, 0, 7); c.fill(); c.fillStyle = '#1c1c1c'; c.font = `600 ${u * 4.2}px "Segoe UI"`; c.textBaseline = 'middle'; c.fillText(o.nombre || 'tu nombre', x + b + u * 16, iy - u * 7.5); cubrir(c, o.imgs[0], x + b, iy, iw, ih); c.strokeStyle = '#1c1c1c'; c.lineWidth = u * 0.6; const ic = iy + ih + u * 8, cx = x + b + u * 8; c.beginPath(); c.moveTo(cx, ic + u * 3); c.bezierCurveTo(cx - u * 7, ic - u * 1.5, cx - u * 3, ic - u * 5, cx, ic - u * 1.6); c.bezierCurveTo(cx + u * 3, ic - u * 5, cx + u * 7, ic - u * 1.5, cx, ic + u * 3); c.stroke(); caja(c, cx + u * 8, ic - u * 3, u * 7, u * 5.4, u * 2); c.stroke(); c.fillStyle = '#e4e4e4'; caja(c, x + b + u * 4, ic + u * 7, u * 58, u * 2.6, u); c.fill(); caja(c, x + b + u * 4, ic + u * 12, u * 38, u * 2.6, u); c.fill(); } else cubrir(c, o.imgs[0], x + b, y + b, w - 2 * b, h - 2 * b);
    c.restore(); c.fillStyle = '#060606'; caja(c, x + w / 2 - w * 0.13, y + b + w * 0.035, w * 0.26, w * 0.072, w * 0.036); c.fill(); c.save(); caja(c, x + b, y + b, w - 2 * b, h - 2 * b, r - b); c.clip(); const v = c.createLinearGradient(x, y, x + w, y + h * 0.6); v.addColorStop(0, 'rgba(255,255,255,.13)'); v.addColorStop(0.42, 'rgba(255,255,255,.04)'); v.addColorStop(0.425, 'rgba(255,255,255,0)'); c.fillStyle = v; c.fillRect(x, y, w, h); c.restore();
  }, usa: ['pared', 'tam', 'pantalla', 'nombre'] },
  revista: { nombre: 'Portada de revista', fotos: 1, prop: 4 / 5, pinta(c, W, H, o) {
    pared(c, W, H, o.pared, 0.9); const h = H * 0.78 * (o.tam / 100), w = h * 0.77, x = (W - w) / 2, y = (H - h) / 2, u = w / 100;
    sombra(c, () => caja(c, x, y, w, h), [[H * 0.03, H * 0.05, 0.32, H * 0.02], [H * 0.006, H * 0.012, 0.35, H * 0.004]]); c.fillStyle = '#efede8'; for (let i = 4; i > 0; i--) { c.fillStyle = i % 2 ? '#e2dfd8' : '#f8f6f1'; c.fillRect(x + i * u * 0.22, y + i * u * 0.16, w, h); }
    c.save(); c.beginPath(); c.rect(x, y, w, h); c.clip(); cubrir(c, o.imgs[0], x, y, w, h); const t = (s, px, f, a, X, Y, p = 400) => { c.font = `${p} ${px}px "${f}"`; c.textAlign = a; c.fillText(s, X, Y); }; c.fillStyle = o.tinta; c.textBaseline = 'alphabetic';
    const T = o.titulo || 'AURORA'; let px = 40 * u; c.font = `700 ${px}px "${o.fuente}"`; px = Math.min(px, (px * 90 * u) / c.measureText(T).width); t(T, px, o.fuente, 'center', x + w / 2, y + u * 5 + px * 0.78, 700); t(o.numero || 'Nº 1', 2.6 * u, 'Bahnschrift', 'left', x + 5 * u, y + u * 4.6); t(o.fecha || '', 2.6 * u, 'Bahnschrift', 'right', x + w - 5 * u, y + u * 4.6);
    const L = (o.lineas || '').split('\n').filter(Boolean); let Y = y + h - 9 * u - (L.length - 1) * 5.6 * u; L.forEach((s, i) => { t(s, (i ? 3.7 : 6.4) * u, i ? 'Bahnschrift' : o.fuente, 'left', x + 5 * u, Y, i ? 400 : 700); Y += 5.6 * u; });
    const g = c.createLinearGradient(x, 0, x + w, 0); g.addColorStop(0, 'rgba(0,0,0,.30)'); g.addColorStop(0.018, 'rgba(255,255,255,.20)'); g.addColorStop(0.045, 'rgba(0,0,0,.10)'); g.addColorStop(0.09, 'rgba(255,255,255,.04)'); g.addColorStop(1, 'rgba(255,255,255,.05)'); c.fillStyle = g; c.fillRect(x, y, w, h); c.restore(); ventana(c, W, H, o.ventana / 100);
  }, usa: ['pared', 'tam', 'ventana', 'revista'] },
  valla: { nombre: 'Valla en la calle', fotos: 1, prop: 16 / 9, pinta(c, W, H, o) {
    const g = c.createLinearGradient(0, 0, 0, H); g.addColorStop(0, mezcla(o.pared, '#5d7894', 0.72)); g.addColorStop(0.72, mezcla(o.pared, '#f0d9bd', 0.75)); c.fillStyle = g; c.fillRect(0, 0, W, H);
    const r = azar(o.semilla), casas = (y0, alto, col) => { c.fillStyle = col; for (let x = -W * 0.05; x < W;) { const w = W * (0.05 + r() * 0.08), h = H * alto * (0.55 + r() * 0.75); c.fillRect(x, y0 - h, w + 1, h + H); x += w; } }; casas(H * 0.9, 0.24, '#9aa1a8'); casas(H * 0.93, 0.15, '#737b84'); c.fillStyle = '#3c4045'; c.fillRect(0, H * 0.93, W, H * 0.07);
    const a = [W * 0.20, H * 0.14], b = [W * 0.82, H * 0.23], d = [W * 0.82, H * 0.66], e = [W * 0.20, H * 0.70]; c.fillStyle = '#2d3035'; for (const x of [0.36, 0.66]) c.fillRect(W * x, H * 0.6, W * 0.018, H * 0.38);
    c.save(); c.fillStyle = '#24272b'; c.beginPath(); for (const [x, y] of [[a[0] - W * 0.012, a[1] - H * 0.022], [b[0] + W * 0.01, b[1] - H * 0.018], [d[0] + W * 0.01, d[1] + H * 0.018], [e[0] - W * 0.012, e[1] + H * 0.024]]) c.lineTo(x, y); c.fill(); c.restore();
    enPerspectiva(c, 1500, 780, [a, b, d, e], (k, w, h) => { cubrir(k, o.imgs[0], 0, 0, w, h); const s = k.createLinearGradient(0, 0, w, h); s.addColorStop(0, 'rgba(255,240,215,.14)'); s.addColorStop(1, 'rgba(10,20,40,.16)'); k.fillStyle = s; k.fillRect(0, 0, w, h); });
  }, usa: ['pared', 'semilla'] },
};
Object.assign(ESCENAS, {
  galeria: { nombre: 'Tres cuadros', fotos: 3, prop: 3 / 2, pinta(c, W, H, o) {
    pared(c, W, H, o.pared, 1); const n = Math.max(1, Math.min(3, o.imgs.length)), im = Array.from({ length: 3 }, (_, i) => o.imgs[i % n]), h = H * 0.44 * (o.tam / 100), w = h * 0.76, hueco = W * 0.045, x0 = (W - 3 * w - 2 * hueco) / 2, y = H * 0.44 - h / 2, col = { roble: ['#c49b6c', '#8f6a42'], negro: ['#2b2a29', '#121212'], blanco: ['#f6f5f2', '#cfccc6'], nogal: ['#6b4630', '#3f281a'] }[o.marco], m = h * 0.022, p = w * 0.12 * (o.margen / 100);
    for (let i = 0; i < 3; i++) { const x = x0 + i * (w + hueco); sombra(c, () => caja(c, x, y, w, h), [[H * 0.03, H * 0.05, 0.28, H * 0.018], [H * 0.008, H * 0.014, 0.32, H * 0.006]]); const g = c.createLinearGradient(x, y, x + w, y + h); g.addColorStop(0, col[0]); g.addColorStop(1, col[1]); c.fillStyle = g; c.fillRect(x, y, w, h); c.fillStyle = '#f7f5f0'; c.fillRect(x + m, y + m, w - 2 * m, h - 2 * m); cubrir(c, im[i], x + m + p, y + m + p, w - 2 * (m + p), h - 2 * (m + p)); c.strokeStyle = 'rgba(0,0,0,.22)'; c.lineWidth = m * 0.5; c.strokeRect(x + m * 1.2, y + m * 1.2, w - 2.4 * m, h - 2.4 * m); const v = c.createLinearGradient(x, y, x + w, y + h); v.addColorStop(0.15, 'rgba(255,255,255,0)'); v.addColorStop(0.25, 'rgba(255,255,255,.07)'); v.addColorStop(0.42, 'rgba(255,255,255,0)'); c.fillStyle = v; c.fillRect(x + m, y + m, w - 2 * m, h - 2 * m); }
    // banco de madera al pie
    const by = H * 0.88, bx = W * 0.24, bw = W * 0.52, bh = H * 0.03; c.fillStyle = 'rgba(0,0,0,.10)'; c.fillRect(0, H * 0.965, W, H * 0.035); for (const q of [bx + bw * 0.05, bx + bw * 0.91]) { c.fillStyle = '#7c5a3a'; c.fillRect(q, by, bw * 0.04, H - by); } sombra(c, () => caja(c, bx, by, bw, bh, 4), [[H * 0.012, H * 0.02, 0.4]]); const g = c.createLinearGradient(0, by, 0, by + bh); g.addColorStop(0, '#c79a6b'); g.addColorStop(1, '#8d683f'); c.fillStyle = g; caja(c, bx, by, bw, bh, 4); c.fill(); ventana(c, W, H, o.ventana / 100);
  }, usa: ['pared', 'marco', 'tam', 'margen', 'ventana'] },
  portatil: { nombre: 'Portátil', fotos: 1, prop: 3 / 2, pinta(c, W, H, o) {
    pared(c, W, H, o.pared, 0.9); const w = W * 0.62 * (o.tam / 100), h = w * 0.64, x = (W - w) / 2, y = H * 0.5 - h * 0.56, r = w * 0.022, b = w * 0.014, by = y + h, bh = w * 0.022, bx = x - w * 0.085, bw = w * 1.17; c.fillStyle = 'rgba(0,0,0,.07)'; c.fillRect(0, by + bh * 0.4, W, H); sombra(c, () => caja(c, bx, by, bw, bh, bh * 0.5), [[bh * 1.2, bh * 3.2, 0.42], [bh * 0.4, bh * 0.9, 0.45]]);
    c.fillStyle = '#0b0b0c'; c.beginPath(); c.roundRect(x, y, w, h, [r, r, 0, 0]); c.fill(); c.strokeStyle = '#9b9da0'; c.lineWidth = w * 0.0025; c.stroke(); cubrir(c, o.imgs[0], x + b, y + b, w - 2 * b, h - b * 2.2); const v = c.createLinearGradient(x, y, x + w * 0.8, y + h); v.addColorStop(0, 'rgba(255,255,255,.10)'); v.addColorStop(0.4, 'rgba(255,255,255,.03)'); v.addColorStop(0.402, 'rgba(255,255,255,0)'); c.fillStyle = v; c.fillRect(x + b, y + b, w - 2 * b, h - b * 2.2);
    const g = c.createLinearGradient(0, by, 0, by + bh); g.addColorStop(0, '#e6e7e9'); g.addColorStop(0.25, '#c3c5c8'); g.addColorStop(1, '#77797d'); c.fillStyle = g; c.beginPath(); c.roundRect(bx, by, bw, bh, [bh * 0.15, bh * 0.15, bh * 0.8, bh * 0.8]); c.fill(); c.fillStyle = '#9a9ca0'; c.beginPath(); c.roundRect(W / 2 - w * 0.075, by, w * 0.15, bh * 0.42, [0, 0, bh * 0.4, bh * 0.4]); c.fill();
  }, usa: ['pared', 'tam'] },
  abierto: { nombre: 'Libro abierto', fotos: 2, prop: 3 / 2, pinta(c, W, H, o) {
    pared(c, W, H, o.pared, 0.8); const pw = W * 0.38 * (o.tam / 100), h = pw * 1.18, x = W / 2, y = (H - h) / 2, m = pw * 0.09 * (o.margen / 100); sombra(c, () => caja(c, x - pw, y, 2 * pw, h, 4), [[H * 0.03, H * 0.05, 0.32, H * 0.012], [H * 0.008, H * 0.014, 0.34]]); for (let i = 5; i >= 0; i--) { c.fillStyle = i % 2 ? '#e3dfd6' : '#f6f3ec'; c.fillRect(x - pw - i * pw * 0.004, y + i * pw * 0.0035, 2 * pw + i * pw * 0.008, h); } c.fillStyle = '#fbf9f4'; c.fillRect(x - pw, y, 2 * pw, h);
    const uno = o.imgs.length < 2; if (uno) { c.save(); c.beginPath(); c.rect(x - pw, y, 2 * pw, h); c.clip(); cubrir(c, o.imgs[0], x - pw, y, 2 * pw, h); c.restore(); } else { cubrir(c, o.imgs[0], x - pw + m, y + m, pw - 2 * m, h - 2 * m); cubrir(c, o.imgs[1], x, y, pw, h); }
    const g = c.createLinearGradient(x - pw * 0.34, 0, x + pw * 0.34, 0); for (const [p, k] of [[0, 'rgba(0,0,0,0)'], [0.3, 'rgba(255,255,255,.10)'], [0.44, 'rgba(0,0,0,.10)'], [0.5, 'rgba(0,0,0,.42)'], [0.56, 'rgba(0,0,0,.14)'], [0.68, 'rgba(255,255,255,.12)'], [1, 'rgba(0,0,0,0)']]) g.addColorStop(p, k); c.fillStyle = g; c.fillRect(x - pw * 0.34, y, pw * 0.68, h); ventana(c, W, H, o.ventana / 100);
  }, usa: ['pared', 'tam', 'margen', 'ventana'] },
  tarjetas: { nombre: 'Tarjetas', fotos: 2, prop: 3 / 2, pinta(c, W, H, o) {
    pared(c, W, H, o.pared, 0.75); const w = W * 0.36 * (o.tam / 100), h = w * 0.62, tarjeta = (cx, cy, a, f) => { c.save(); c.translate(cx, cy); c.rotate(a); sombra(c, () => caja(c, -w / 2, -h / 2, w, h, w * 0.008), [[H * 0.016, H * 0.028, 0.30, H * 0.01], [3, 5, 0.32]]); c.beginPath(); c.roundRect(-w / 2, -h / 2, w, h, w * 0.008); c.clip(); f(); c.restore(); };
    tarjeta(W * 0.40, H * 0.38, -0.16, () => cubrir(c, o.imgs[0], -w / 2, -h / 2, w, h)); tarjeta(W * 0.60, H * 0.63, -0.16, () => { c.fillStyle = '#faf8f3'; c.fillRect(-w / 2, -h / 2, w, h); c.fillStyle = '#23211e'; c.textBaseline = 'alphabetic'; let px = w * 0.085; c.font = `400 ${px}px "${o.fuente}"`; const t = o.titulo || 'AURORA'; px = Math.min(px, (px * w * 0.8) / c.measureText(t).width); c.font = `400 ${px}px "${o.fuente}"`; c.fillText(t, -w * 0.4, -h * 0.12); c.font = `${w * 0.032}px "Bahnschrift"`; c.fillStyle = '#5c574f'; (o.lineas || '').split('\n').slice(0, 4).forEach((s, i) => c.fillText(s, -w * 0.4, h * 0.10 + i * w * 0.048)); }); ventana(c, W, H, o.ventana / 100);
  }, usa: ['pared', 'tam', 'ventana', 'revista'] },
});
const INICIO = { escena: 'cuadro', fotos: [], pared: '#e7e4df', marco: 'roble', tam: 100, margen: 100, ventana: 55, semilla: 1, pantalla: 'completa', nombre: '', titulo: 'AURORA', numero: 'Nº 1', fecha: '', lineas: 'Donde acaba el mar\nUn viaje por la costa norte\nLuz de invierno', fuente: 'Georgia', tinta: '#ffffff' };

const cache = new Map();
/** Imagen acabada de una foto: la revelada si existe, o la original. */
export async function imagen(id, v = 0) { const k = `${id}-${v}`; if (!cache.has(k)) { cache.set(k, (async () => { const r = await fetch(nativo.urlFoto(id, { lado: 1600, v })); if (!r.ok) throw new Error('No se encuentra una de las fotos.'); return createImageBitmap(await r.blob()); })().catch((e) => { cache.delete(k); throw e; })); if (cache.size > 40) { const p = cache.keys().next().value; cache.get(p).then((b) => b.close?.(), () => {}); cache.delete(p); } } return cache.get(k); }
export const olvidarImagenes = () => cache.clear();

export async function montar(raiz, barra, { avisar }) {
  const guardado = await almacen.cargar('mockups', {}), o = Object.assign(guardado, { ...INICIO, ...guardado });
  const lienzo = el('canvas'), centro = el('div', { className: 'centro lienzo-escena' }, lienzo), panel = el('aside', { className: 'lateral derecha compacto' }), escenas = el('div', { className: 'escenas' }); escenas.setAttribute('role', 'radiogroup'); escenas.setAttribute('aria-label', 'Escena');
  raiz.classList.add('mockups'); raiz.append(el('div', { className: 'centro' }, centro, escenas), panel);
  const elegir = async () => { const l = await elegirFotos({ varias: ESCENAS[o.escena].fotos > 1, titulo: ESCENAS[o.escena].fotos > 1 ? `Elige hasta ${ESCENAS[o.escena].fotos} fotos` : 'Elige una foto' }); if (l.length) { o.fotos = l.map((x) => x.id).slice(0, 5); guarda(); minis(); } };
  const bElegir = el('button', { type: 'button', className: 'boton', textContent: 'Elegir foto', onclick: () => elegir().catch((e) => avisar(String(e?.message ?? e))) }), nota = el('span', { className: 'nota' });
  barra.append(bElegir, nota, el('span', { className: 'hueco-flexible' }), el('button', { type: 'button', className: 'boton principal', textContent: 'Guardar imagen', onclick: exportar })); bElegir.disabled = !nativo.esPrograma;
  const imgs = async (n) => (await Promise.all(o.fotos.slice(0, n).map((id) => imagen(id, version).catch(() => null)))).filter(Boolean); let version = Date.now(), turno = 0;
  async function pinta(c, escena, W, H, k) { const e = ESCENAS[escena], im = await imgs(e.fotos); c.setTransform(k, 0, 0, k, 0, 0); e.pinta(c, W, H, { ...o, imgs: im }); }
  const medidas = (e) => { const p = ESCENAS[e].prop; return p >= 1 ? [ALTO * p, ALTO] : [ALTO, ALTO / p]; };
  async function ver() {
    const mio = ++turno, [W, H] = medidas(o.escena), d = devicePixelRatio, k = Math.min((centro.clientWidth - 48) / W, (centro.clientHeight - 48) / H); if (k <= 0) return; const b = new OffscreenCanvas(Math.round(W * k * d), Math.round(H * k * d));
    try { await pinta(b.getContext('2d'), o.escena, W, H, k * d); } catch (e) { console.error(e); return avisar(String(e?.message ?? e)); } if (mio !== turno) return; lienzo.width = b.width; lienzo.height = b.height; lienzo.style.width = `${W * k}px`; lienzo.getContext('2d').drawImage(b, 0, 0);
  }
  async function exportar() { const [W, H] = medidas(o.escena); try { const b = await nativo.guardarComo(`Mockup - ${ESCENAS[o.escena].nombre}.jpg`, async () => { const l = new OffscreenCanvas(W, H); await pinta(l.getContext('2d'), o.escena, W, H, 1); return l.convertToBlob({ type: 'image/jpeg', quality: 0.95 }); }); if (b) avisar('Mockup guardado.'); } catch (e) { avisar(String(e?.message ?? e)); } }
  const guarda = () => { almacen.guardar('mockups'); ver(); };
  // Panel
  const usos = {}, pon = (uso, n, poner) => { panel.append(n); (usos[uso] ??= []).push([n, poner]); };
  const color = el('div', { className: 'opciones' }, el('span', { textContent: 'Fondo' })), cs = el('div', { className: 'colores' }), libre = el('input', { type: 'color', title: 'Otro color', oninput: () => { o.pared = libre.value; guarda(); poner(); } }); const bc = PAREDES.map(([k, n]) => { const b = el('button', { type: 'button', title: n, ariaLabel: n, style: `background:${k}`, onclick: () => { o.pared = k; guarda(); poner(); } }); cs.append(b); return [k, b]; }); cs.append(libre); color.append(cs); pon('pared', color, () => { libre.value = o.pared; bc.forEach(([k, b]) => b.setAttribute('aria-pressed', k === o.pared)); });
  const op = (id, uso, n, l) => { const c = opciones(n, l, (v) => { o[id] = v; guarda(); poner(); }); pon(uso, c.caja, () => c.poner(o[id])); }, de = (id, uso, n, min, max, ini) => { const c = deslizador({ id: `m-${id}`, nombre: n, min, max, inicial: ini }, (v) => { o[id] = v; ver(); }, guarda); pon(uso, c.caja, () => c.poner(o[id])); }, te = (id, uso, n, filas) => { const q = el(filas ? 'textarea' : 'input', { className: 'campo', oninput: () => { o[id] = q.value; guarda(); } }); if (filas) q.rows = filas; pon(uso, el('label', { className: 'etiqueta' }, n, q), () => { q.value = o[id]; }); };
  op('marco', 'marco', 'Marco', [['roble', 'Roble'], ['nogal', 'Nogal'], ['negro', 'Negro'], ['blanco', 'Blanco']]); de('tam', 'tam', 'Tamaño', 60, 125, 100); de('margen', 'margen', 'Margen blanco', 0, 220, 100); de('ventana', 'ventana', 'Luz de ventana', 0, 100, 55);
  op('pantalla', 'pantalla', 'Pantalla', [['completa', 'Completa'], ['publicacion', 'Publicación']]); te('nombre', 'nombre', 'Nombre del perfil'); te('titulo', 'revista', 'Cabecera'); te('numero', 'revista', 'Número'); te('fecha', 'revista', 'Fecha'); te('lineas', 'revista', 'Titulares, uno por línea', 4);
  const fu = el('select', { className: 'campo', onchange: () => { o.fuente = fu.value; guarda(); } }, ...FUENTES.map((f) => new Option(f, f))); pon('revista', el('label', { className: 'etiqueta' }, 'Tipografía', fu), () => { fu.value = o.fuente; }); op('tinta', 'revista', 'Tinta', [['#ffffff', 'Blanca'], ['#141414', 'Negra'], ['#e8c547', 'Amarilla'], ['#d0342c', 'Roja']]);
  pon('semilla', el('button', { type: 'button', className: 'boton borde', textContent: 'Probar otra colocación', onclick: () => { o.semilla = (o.semilla % 997) + 1; guarda(); } }), () => {});
  const poner = () => { for (const [uso, l] of Object.entries(usos)) for (const [n, f] of l) { n.hidden = !ESCENAS[o.escena].usa.includes(uso); f(); } };
  const bs = Object.entries(ESCENAS).map(([k, e]) => { const c = el('canvas', { width: 240, height: 150 }), b = el('button', { type: 'button', onclick: () => { o.escena = k; marca(); poner(); guarda(); } }, c, e.nombre); b.setAttribute('role', 'radio'); escenas.append(b); return [k, b, c]; });
  const marca = () => { bs.forEach(([k, b]) => { b.setAttribute('aria-checked', k === o.escena); if (k === o.escena) b.scrollIntoView({ block: 'nearest', inline: 'nearest' }); }); bElegir.textContent = ESCENAS[o.escena].fotos > 1 ? 'Elegir fotos' : 'Elegir foto'; nota.textContent = o.fotos.length ? '' : nativo.esPrograma ? 'Elige una foto de tu biblioteca para empezar.' : 'Las fotos se eligen en el programa de Windows.'; };
  async function minis() { marca(); for (const [k, , c] of bs) { const [W, H] = medidas(k), z = Math.min(240 / W, 150 / H), x = c.getContext('2d'), l = new OffscreenCanvas(W * z, H * z); await pinta(l.getContext('2d'), k, W, H, z).catch(() => {}); x.fillStyle = '#1b1b1b'; x.fillRect(0, 0, 240, 150); x.drawImage(l, (240 - l.width) / 2, (150 - l.height) / 2); } }
  poner(); marca(); new ResizeObserver(ver).observe(centro);
  return { medicion: { o, guarda, minis, poner, ESCENAS }, mostrar(si) { if (si) { version = Date.now(); ver(); minis(); } else olvidarImagenes(); } };
}
