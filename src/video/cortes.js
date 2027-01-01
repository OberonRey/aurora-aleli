// Transiciones entre dos fotos a pantalla completa. Cada corte puede llevar la suya.
// `A` pinta cómo quedó la foto anterior y `B`, la nueva; las dos aceptan una caja (x, y, ancho, alto). `p` va de 0 a 1.
import { azar } from '../capa.js';

export const lim = (v) => Math.min(1, Math.max(0, v)), suave = (x) => { x = lim(x); return x * x * (3 - 2 * x); }, frena = (x) => 1 - (1 - lim(x)) ** 3, ambos = (x) => { x = lim(x); return x < 0.5 ? 4 * x ** 3 : 1 - (-2 * x + 2) ** 3 / 2; };
export const conAlfa = (c, a, f) => { if (a <= 0) return; c.save(); c.globalAlpha *= lim(a); f(); c.restore(); };
export const sombra = (c, b, o, a = 0.35) => { const k = Math.abs(c.getTransform().a) || 1; c.shadowColor = `rgba(10,8,6,${a})`; c.shadowBlur = b * k; c.shadowOffsetY = o * k; };

const ZOOM = [['recuadro', 'Foto pequeña', 8, 45, 17, ' %'], ['saltos', 'Saltitos', 4, 30, 10, 'fluidez'], ['temblor', 'Temblor', 0, 100, 30, ' %'], ['frena', 'Velocidad', [[true, 'Frena al final'], [false, 'Constante']], true]];
/** Avance del zoom: a saltitos si se pide, con el temblor que le toca a ese salto. */
function impulso(k) {
  const { local, tr, aj, W, H, i } = k, n = aj.saltos, a = n >= 30 ? local : (Math.floor(local * n + 1e-6) + 1) / n, q = lim(a / tr), e = aj.frena ? Math.sin((q * Math.PI) / 2) : q, r = azar(i * 977 + Math.round(a * 60)), m = q < 1 ? (aj.temblor / 100) * 0.055 : 0;
  return { e, dx: (r() - 0.5) * m * W, dy: (r() - 0.5) * m * H, g: (r() - 0.5) * m * 0.5 };
}
/** Gira y desplaza el plano como una cámara en mano, sin dejar ver los bordes. */
const enMano = (c, m, W, H, f) => { c.save(); if (m.dx || m.dy || m.g) { const s = 1 + (2 * Math.max(Math.abs(m.dx) / W, Math.abs(m.dy) / H) + Math.abs(m.g) * Math.max(W / H, H / W)); c.translate(W / 2 + m.dx, H / 2 + m.dy); c.rotate(m.g); c.scale(s, s); c.translate(-W / 2, -H / 2); } f(); c.restore(); };

const copias = new Map();
/** Copia de lo que ya hay pintado en `c`, para deformarlo. El lienzo `nombre` se reutiliza. */
function copiaDe(c, nombre, W, H, tinte) {
  const m = c.getTransform(), a = Math.abs(m.a) || 1, d = Math.abs(m.d ?? m.a) || 1, w = Math.max(2, Math.round(W * a)), h = Math.max(2, Math.round(H * d)); let l = copias.get(nombre); if (!l) { l = new OffscreenCanvas(w, h); copias.set(nombre, l); } if (l.width !== w || l.height !== h) { l.width = w; l.height = h; }
  const g = l.getContext('2d'); g.globalCompositeOperation = 'source-over'; if (tinte) { g.drawImage(tinte.de, 0, 0, w, h); g.globalCompositeOperation = 'multiply'; g.fillStyle = tinte.color; g.fillRect(0, 0, w, h); g.globalCompositeOperation = 'source-over'; } else g.drawImage(c.canvas, m.e ?? 0, m.f ?? 0, W * a, H * d, 0, 0, w, h); return l;
}

export const CORTES = {
  corte: { nombre: 'Corte seco', tr: 0, pinta: (c, k) => k.B() },
  // La cámara retrocede de golpe: la foto anterior estaba dentro de la nueva y se queda ahí, pequeña.
  alejar: { nombre: 'Alejar', tr: 0.9, queda: true, ajustes: [...ZOOM, ['quieto', 'Foto nueva', [[false, 'Se aleja también'], [true, 'Quieta']], false]], pinta(c, k) {
    const { W, H, aj } = k, R = aj.recuadro / 100, m = impulso(k), z = R ** m.e, [ox, oy] = k.sitio(R); if (k.p >= 1) { k.B(); return k.A(ox * W, oy * H, R * W, R * H); }
    if (aj.quieto) { k.B(); const q = (1 - z) / (1 - R); return enMano(c, { ...m, g: 0, dx: m.dx * z, dy: m.dy * z }, W, H, () => k.A(ox * q * W, oy * q * H, z * W, z * H)); }
    enMano(c, m, W, H, () => { const v = R / z, q = (1 - v) / (1 - R), w = W / v, h = H / v, x = -ox * q * w, y = -oy * q * h; k.B(x, y, w, h); k.A(x + ox * w, y + oy * h, R * w, R * h); });
  } },
  acercar: { nombre: 'Acercar', tr: 0.9, ajustes: ZOOM, pinta(c, k) { const { W, H, aj } = k, R = aj.recuadro / 100, m = impulso(k), v = R ** m.e, [ox, oy] = k.sitio(R, true); if (k.p >= 1) return k.B(); enMano(c, m, W, H, () => { const q = (1 - v) / (1 - R), w = W / v, h = H / v, x = -ox * q * w, y = -oy * q * h; k.A(x, y, w, h); k.B(x + ox * w, y + oy * h, R * w, R * h); }); } },
  encoger: { nombre: 'Encoger', tr: 0.6, pinta(c, k) { const { W, H } = k, p = ambos(k.p), s = 1 - 0.86 * p, w = W * s, h = H * s; k.B(); conAlfa(c, 1 - suave((p - 0.7) / 0.3), () => { sombra(c, W * 0.05, W * 0.02, 0.5); c.beginPath(); c.roundRect((W - w) / 2, (H - h) / 2, w, h, W * 0.03 * p); c.fill(); c.shadowColor = 'transparent'; c.clip(); k.A((W - w) / 2, (H - h) / 2, w, h); }); } },
  recorte: { nombre: 'Recortable', tr: 1.1, ia: true, ajustes: [['entrada', 'Entrada', [['sube', 'Desde abajo'], ['crece', 'Crece']], 'sube']], pinta(c, k) {
    const { W, H, p, aj } = k, s = k.silueta(), e = frena(p / 0.4), abre = ambos((p - 0.52) / 0.48); k.A(); if (!s) { const q = 0.35 + 0.65 * ambos((p - 0.35) / 0.65), m = W * 0.014 * (1 - suave((p - 0.8) / 0.2)), w = W * q * (0.7 + 0.3 * e), h = H * q * (0.7 + 0.3 * e); return conAlfa(c, p / 0.12, () => { c.save(); sombra(c, W * 0.03, W * 0.01); c.fillStyle = '#fff'; c.fillRect((W - w) / 2 - m, (H - h) / 2 - m, w + 2 * m, h + 2 * m); c.restore(); k.B((W - w) / 2, (H - h) / 2, w, h); }); }
    if (abre > 0) { c.save(); c.beginPath(); c.arc(W / 2, H * 0.55, Math.hypot(W, H) * 0.62 * abre, 0, 7); c.clip(); k.B(); c.restore(); if (abre >= 1) return; }
    c.save(); if (aj.entrada === 'crece') { const q = 0.25 + 0.75 * e + 0.05 * Math.sin(e * Math.PI); c.translate(W / 2, H * 0.62); c.scale(q, q); c.translate(-W / 2, -H * 0.62); } else c.translate(0, (1 - e) * H * 0.95); if (abre < 0.7) conAlfa(c, 1 - abre / 0.7, () => k.B(0, 0, W, H, { solo: s.borde })); k.B(0, 0, W, H, { solo: s.solo }); c.restore();
  } },
  fundido: { nombre: 'Fundido', tr: 0.9, pinta(c, k) { k.A(); conAlfa(c, suave(k.p), () => k.B()); } },
  golpe: { nombre: 'Golpe', tr: 0.28, pinta(c, k) { const z = 0.1 * (1 - frena(k.p)); k.B(-k.W * z / 2, -k.H * z / 2, k.W * (1 + z), k.H * (1 + z)); } },
  empuje: { nombre: 'Empuje', tr: 0.5, pinta(c, k) { const { W, H, i } = k, p = 1 - ambos(k.p), [x, y] = [[1, 0], [0, 1], [-1, 0], [0, -1]][i % 4]; k.A(-x * W * (1 - p), -y * H * (1 - p)); k.B(x * W * p, y * H * p); } },
  partir: { nombre: 'Abrir en dos', tr: 0.7, pinta(c, k) { const { W, H } = k, p = ambos(k.p), ver = W < H; k.B(); for (const s of [-1, 1]) { c.save(); c.beginPath(); if (ver) { c.translate(0, s * p * H * 0.5); c.rect(0, s < 0 ? 0 : H / 2, W, H / 2); } else { c.translate(s * p * W * 0.5, 0); c.rect(s < 0 ? 0 : W / 2, 0, W / 2, H); } c.clip(); k.A(); c.restore(); } } },
  persiana: { nombre: 'Persiana', tr: 0.8, pinta(c, k) { const { W, H, i } = k, N = 7; k.A(); for (let s = 0; s < N; s++) { const q = i % 2 ? s : N - 1 - s, p = ambos(k.p * 1.7 - (q / N) * 0.7); if (p <= 0) continue; c.save(); c.beginPath(); c.rect(0, (H * s) / N, W, (H / N) * p + 0.6); c.clip(); k.B(); c.restore(); } } },
  destello: { nombre: 'Destello', tr: 0.45, pinta(c, k) { const { W, H, p } = k; if (p < 0.22) k.A(); else k.B(); const a = p < 0.22 ? (p / 0.22) ** 2 : (1 - (p - 0.22) / 0.78) ** 2; conAlfa(c, a, () => { c.fillStyle = '#fffaf0'; c.fillRect(0, 0, W, H); }); } },
  // La película se vela: una mancha de luz cálida cruza la imagen y tapa el cambio.
  velado: { nombre: 'Película velada', tr: 0.85, pinta(c, k) {
    const { W, H, p, i } = k, r = azar(i * 31 + 7), L = Math.hypot(W, H), izq = r() < 0.5; k.A(); conAlfa(c, suave((p - 0.32) / 0.3), () => k.B()); const f = Math.sin(lim(p) * Math.PI); c.save(); c.globalCompositeOperation = 'screen';
    for (let j = 0; j < 3; j++) { const t = p * 1.5 - 0.25 + (r() - 0.5) * 0.3, x = (izq ? t : 1 - t) * W, y = (0.2 + r() * 0.6) * H, R = L * (0.45 + r() * 0.35) * (0.5 + 0.7 * f), g = c.createRadialGradient(x, y, 0, x, y, R), a = f * (j ? 0.75 : 1); g.addColorStop(0, `rgba(255,236,190,${a})`); g.addColorStop(0.35, `rgba(255,150,50,${a * 0.85})`); g.addColorStop(0.7, `rgba(210,40,15,${a * 0.45})`); g.addColorStop(1, 'rgba(120,0,0,0)'); c.fillStyle = g; c.fillRect(0, 0, W, H); } c.restore();
  } },
  // Como un televisor que pierde la sincronía: la imagen rueda varias veces.
  rodar: { nombre: 'Imagen que rueda', tr: 0.6, pinta(c, k) { const { W, H } = k, v = ambos(k.p) * 3, paso = Math.sin(lim(k.p) * Math.PI) * 0.16, n = paso > 0.02 ? 4 : 1; for (let s = 0; s < n; s++) conAlfa(c, 1 / (s + 1), () => { const y = v - (s / n) * paso; for (let j = Math.floor(y); j <= Math.floor(y) + 1; j++) { const o = (j - y) * H; (j === 0 || j === 2 ? k.A : k.B)(0, o, W, H); c.fillStyle = '#0a0908'; c.fillRect(0, o - H * 0.018, W, H * 0.036 * (j ? 1 : 0)); } }); } },
  // La luz pasa por un prisma: los colores se separan y dos caras del cristal repiten la imagen.
  prisma: { nombre: 'Prisma', tr: 0.7, ajustes: [['fuerza', 'Fuerza', 10, 100, 55, ' %']], pinta(c, k) {
    const { W, H, p, i, aj } = k, f = Math.sin(lim(p) * Math.PI), F = aj.fuerza / 100, L = Math.min(W, H), r = azar(i * 53 + 9), giro = r() * 6.283; k.A(); conAlfa(c, suave((p - 0.3) / 0.4), () => k.B()); if (f < 0.02) return; const im = copiaDe(c, 'prisma', W, H), d = L * 0.06 * F * f * f, z = 1 + (2.2 * d) / L, x = (-W * (z - 1)) / 2, y = (-H * (z - 1)) / 2;
    c.fillStyle = '#000'; c.fillRect(0, 0, W, H); ['#ff0000', '#00ff00', '#0000ff'].forEach((color, j) => { const t = copiaDe(c, 'tinte', W, H, { de: im, color }); c.save(); c.globalCompositeOperation = 'lighter'; c.drawImage(t, x + Math.cos(giro) * d * (j - 1), y + Math.sin(giro) * d * (j - 1), W * z, H * z); c.restore(); });
    for (const s of [0, 1]) { const a = giro + s * 2.6 + (p - 0.5) * 0.9, R = Math.hypot(W, H) * 0.62; c.save(); c.globalAlpha *= 0.8 * f; c.beginPath(); c.moveTo(W / 2 + Math.cos(a) * L * 0.07, H / 2 + Math.sin(a) * L * 0.07); for (const q of [-0.42, 0.42]) c.lineTo(W / 2 + Math.cos(a + q) * R, H / 2 + Math.sin(a + q) * R); c.closePath(); c.clip(); const e = 1.18 + 0.1 * F; c.drawImage(im, (W - W * e) / 2 - Math.cos(a) * W * 0.07, (H - H * e) / 2 - Math.sin(a) * H * 0.05, W * e, H * e); c.strokeStyle = 'rgba(255,255,255,.35)'; c.lineWidth = L * 0.003; c.stroke(); c.restore(); }
  } },
  caleidoscopio: { nombre: 'Caleidoscopio', tr: 0.95, ajustes: [['caras', 'Caras', 4, 12, 8, '']], pinta(c, k) {
    const { W, H, p, i, aj } = k, f = Math.sin(lim(p) * Math.PI), N = 2 * Math.round(aj.caras / 2), R = Math.hypot(W, H) / 2, m = Math.PI / N, diag = Math.atan2(H, W); k.A(); conAlfa(c, suave((p - 0.35) / 0.3), () => k.B()); if (f < 0.02) return; const im = copiaDe(c, 'caleidoscopio', W, H);
    // Cada cara mira hacia la esquina de la foto, ampliada lo justo para que nunca falte imagen.
    const cabe = Math.min(...[-1, 0, 1].map((s) => { const a = diag + s * m; return Math.min(W / 2 / Math.max(1e-3, Math.abs(Math.cos(a))), H / 2 / Math.max(1e-3, Math.abs(Math.sin(a)))); })), z = (R / cabe) * 1.03; c.save(); c.globalAlpha *= lim(f * 2.2); c.translate(W / 2, H / 2); c.rotate((i % 2 ? -1 : 1) * (p - 0.5) * 1.3);
    for (let s = 0; s < N; s++) { c.save(); c.rotate(2 * m * s); if (s % 2) c.scale(1, -1); c.beginPath(); c.moveTo(0, 0); c.arc(0, 0, R * 1.02, -m - 0.006, m + 0.006); c.closePath(); c.clip(); c.rotate(-diag); c.scale(z, z); c.drawImage(im, -W / 2, -H / 2, W, H); c.restore(); } c.restore();
  } },
  // Una franja de luz descompuesta cruza el cuadro y deja detrás la foto nueva.
  arcoiris: { nombre: 'Arcoíris', tr: 0.9, pinta(c, k) {
    const { W, H, p, i } = k, L = Math.hypot(W, H), a = (i % 2 ? -1 : 1) * 0.5, an = 0.34, x = (-0.5 - an + suave(p) * (1 + 2 * an)) * L; k.A(); c.save(); c.translate(W / 2, H / 2); c.rotate(a); c.beginPath(); c.rect(-L, -L, L + x, 2 * L); c.rotate(-a); c.translate(-W / 2, -H / 2); c.clip(); k.B(); c.restore();
    c.save(); c.translate(W / 2, H / 2); c.rotate(a); c.globalCompositeOperation = 'screen'; const w = L * an, g = c.createLinearGradient(x - w, 0, x + w, 0); [[0, '90,40,200', 0], [0.2, '70,50,220', 0.16], [0.34, '40,120,255', 0.3], [0.44, '60,220,170', 0.42], [0.5, '255,250,235', 0.8], [0.57, '255,220,90', 0.44], [0.68, '255,130,50', 0.32], [0.82, '230,50,60', 0.16], [1, '190,20,60', 0]].forEach(([s, rgb, alfa]) => g.addColorStop(s, `rgba(${rgb},${alfa})`)); c.fillStyle = g; c.fillRect(x - w, -L, 2 * w, 2 * L); c.restore();
  } },
};
/** Movimiento de una foto mientras está en pantalla; `v` va de 0 a 1. */
export const MOVIMIENTOS = [['', 'El de la plantilla'], ['quieta', 'Quieta'], ['acerca', 'Se acerca'], ['aleja', 'Se aleja'], ['izquierda', 'Hacia la izquierda'], ['derecha', 'Hacia la derecha'], ['sube', 'Hacia arriba'], ['baja', 'Hacia abajo'], ['propio', 'A tu gusto']];
export function movimiento(m, v, j) {
  if (m === 'auto') { const r = azar(j + 3), dx = (r() - 0.5) * 0.9, dy = (r() - 0.5) * 0.9; return { z: j % 2 ? 1.16 - 0.12 * v : 1.04 + 0.12 * v, dx: dx * (v - 0.5), dy: dy * (v - 0.5) }; }
  return m === 'acerca' ? { z: 1 + 0.14 * v } : m === 'aleja' ? { z: 1.14 - 0.14 * v } : m === 'izquierda' ? { z: 1.12, dx: 0.5 - v } : m === 'derecha' ? { z: 1.12, dx: v - 0.5 } : m === 'sube' ? { z: 1.12, dy: 0.5 - v } : m === 'baja' ? { z: 1.12, dy: v - 0.5 } : m === 'leve' ? { z: 1 + 0.05 * v } : { z: 1 };
}
/** Valores de unos ajustes, con los de fábrica donde el usuario no ha tocado. */
export const valores = (lista, a = {}) => Object.fromEntries((lista ?? []).map((x) => { const d = Array.isArray(x[2]) ? x[3] : x[4]; return [x[0], a[x[0]] ?? d]; }));
