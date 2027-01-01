// Plantillas de vídeo: cada una pinta el instante `t`. Todo depende solo del tiempo, así la vista previa y el archivo son iguales.
import { azar } from '../capa.js';
import { bandaPelicula, claro, ventana } from '../lamina.js';
import { CORTES, ambos, conAlfa, frena, lim, movimiento, sombra, suave, valores } from './cortes.js';

const medida = (im) => ({ width: im.videoWidth || im.width, height: im.videoHeight || im.height });
const fondos = new WeakMap();
/** Versión pequeña y desenfocada, para rellenar detrás de una foto que se ve entera. */
function borrosa(im) { const v = im instanceof Object && ('videoWidth' in im || im.vivo), y = !v && fondos.get(im); if (y) return y; const m = medida(im), k = 40 / Math.max(m.width, m.height), l = new OffscreenCanvas(Math.max(2, Math.round(m.width * k)), Math.max(2, Math.round(m.height * k))), g = l.getContext('2d'); g.imageSmoothingQuality = 'high'; g.filter = 'blur(2px)'; g.drawImage(im, -2, -2, l.width + 4, l.height + 4); if (!v) fondos.set(im, l); return l; }
/**
 * Trozo del clip que se ve en una caja. Con `q.f2` viaja del encuadre `q.f` al `q.f2` según `u`, de 0 a 1, con un acercamiento
 * uniforme; con `q.centro` el cuadro sigue a ese punto.
 */
export function encuadre(m, w, h, q, u) {
  const de = (f) => ventana(m, w, h, { ...f, z: f.z ?? 1 }); let v = de(q.f);
  if (q.f2 && u != null) { const b = de(q.f2), s = suave(u), r = b[2] / v[2], k = Math.abs(r - 1) < 1e-3 ? s : (1 - r ** s) / (1 - r); v = v.map((a, j) => a + (b[j] - a) * k); }
  if (q.centro) { const en = (t, a, l) => Math.min(t - l, Math.max(0, a * t - l / 2)); v = [en(m.width, q.centro[0], v[2]), en(m.height, q.centro[1], v[3]), v[2], v[3]]; } return v;
}
/** Pinta el clip `q` en una caja: la llena o se ve entero, con un acercamiento extra. */
function llena(c, q, x, y, w, h, { z = 1, dx = 0, dy = 0, solo, u } = {}) {
  const im = solo ?? q?.im; if (!im) { c.fillStyle = '#2a2a2a'; c.fillRect(x, y, w, h); return; }
  const m = medida(im);
  if (q.f.entera) {
    const z0 = q.f.z ?? 1, zf = q.f2 && u != null ? z0 * ((q.f2.z ?? 1) / z0) ** suave(u) : z0, k = Math.min(w / m.width, h / m.height) * z * zf, a = m.width * k, b = m.height * k; c.save(); c.beginPath(); c.rect(x, y, w, h); c.clip(); if (!solo) { if (q.f.entera === 'desenfoque') { const l = borrosa(q.im), e = Math.max(w / l.width, h / l.height) * 1.15; c.drawImage(l, x + (w - l.width * e) / 2, y + (h - l.height * e) / 2, l.width * e, l.height * e); c.fillStyle = 'rgba(0,0,0,.22)'; } else c.fillStyle = q.f.entera; c.fillRect(x, y, w, h); }
    c.drawImage(im, x + (w - a) / 2 - dx * (z - 1) * a, y + (h - b) / 2 - dy * (z - 1) * b, a, b); return c.restore();
  }
  const v = encuadre(m, w, h, q, u), a = v[2] / z, b = v[3] / z, sx = Math.min(m.width - a, Math.max(0, v[0] + (v[2] - a) * (0.5 + dx))), sy = Math.min(m.height - b, Math.max(0, v[1] + (v[3] - b) * (0.5 + dy))); c.drawImage(im, sx, sy, a, b, x, y, w, h);
}
/** Copia en papel con borde blanco, centrada en (cx, cy). */
function copia(c, q, cx, cy, lado, giro, esc = 1) {
  const m = q?.im ? medida(q.im) : { width: 3, height: 2 }, p = Math.min(1.6, Math.max(0.62, m.width / m.height)), w = p >= 1 ? lado : lado * p, h = p >= 1 ? lado / p : lado, b = lado * 0.045; c.save(); c.translate(cx, cy); c.rotate(giro); c.scale(esc, esc); c.save(); sombra(c, b * 1.3 * esc, b * 0.5 * esc); c.fillStyle = '#fbfaf6'; c.fillRect(-w / 2 - b, -h / 2 - b, w + 2 * b, h + 2 * b); c.restore(); llena(c, q, -w / 2, -h / 2, w, h); c.restore();
}

/**
 * Las que tienen `corte` enseñan las fotos a pantalla completa y usan esa transición salvo que un clip pida otra. Las demás tienen
 * su propia composición: `k` = { t, i, u, tr, n, S, d, W, H, q(j), e, aj }, con el clip actual, su avance y sus ajustes.
 */
export const PLANTILLAS = {
  alejar: { grupo: 'moda', nombre: 'Alejar', nota: 'La cámara salta hacia atrás y cada foto queda dentro de la siguiente', corte: 'alejar', dur: 1.25, zoom: 1.6 },
  acercar: { grupo: 'moda', nombre: 'Acercar', nota: 'La foto nueva aparece pequeña dentro de la anterior y la cámara entra en ella', corte: 'acercar', dur: 1.25, zoom: 1.6 },
  recorte: { grupo: 'moda', nombre: 'Recortable', nota: 'El sujeto entra recortado y luego se abre el resto', corte: 'recorte', dur: 1.8, ia: true },
  libro: { grupo: 'moda', nombre: 'Libro', nota: 'Páginas que pasan deprisa', dur: 0.4, tr: 0.32, escala: 0.6, antes: 2, ajustes: [['tam', 'Tamaño del libro', 40, 95, 74, ' %'], ['pila', 'Páginas', [['auto', 'Automático'], ['lado', 'Al lado'], ['alto', 'Una sobre otra']], 'auto']], pinta(c, k) {
    const { W, H, i, local, tr, e, aj } = k, alto = aj.pila === 'alto' || (aj.pila === 'auto' && W < H), pr = alto ? 1.4 : 0.78, K = aj.tam / 100, w = alto ? Math.min(W * K, (H * K * pr) / 2) : Math.min((W * K) / 2, H * K * pr), h = w / pr, cx = W / 2, cy = H / 2, x = alto ? cx - w / 2 : cx, y = alto ? cy : cy - h / 2; c.fillStyle = e.fondo; c.fillRect(0, 0, W, H);
    c.save(); sombra(c, w * 0.12, w * 0.05); c.fillStyle = '#efece4'; if (alto) c.fillRect(x, cy - h, w, 2 * h); else c.fillRect(cx - w, y, 2 * w, h); c.restore();
    // Primera página: arriba o a la izquierda. Segunda: abajo o a la derecha. `s` la aplasta hacia el lomo mientras gira.
    const pagina = (j, segunda, s = 1, luz = 0) => { c.save(); if (alto) { c.translate(0, cy); c.scale(1, s); c.translate(0, -cy); } else { c.translate(cx, 0); c.scale(s, 1); c.translate(-cx, 0); } const px = alto ? x : segunda ? cx : cx - w, py = alto ? (segunda ? cy : cy - h) : y; if (j < 0) { c.fillStyle = '#f4f1e9'; c.fillRect(px, py, w, h); } else llena(c, k.q(j), px, py, w, h); const g = alto ? c.createLinearGradient(0, cy, 0, segunda ? cy + h : cy - h) : c.createLinearGradient(cx, 0, segunda ? cx + w : cx - w, 0); g.addColorStop(0, 'rgba(20,12,6,.42)'); g.addColorStop(0.07, 'rgba(20,12,6,.12)'); g.addColorStop(0.2, 'rgba(20,12,6,0)'); g.addColorStop(1, 'rgba(20,12,6,0)'); c.fillStyle = g; c.fillRect(px, py, w, h); if (luz) { c.fillStyle = `rgba(10,6,2,${luz})`; c.fillRect(px, py, w, h); } c.restore(); };
    const p = i ? ambos(local / tr) : 1, a = Math.cos(p * Math.PI); pagina(p < 1 ? i - 2 : i - 1, false); pagina(i, true); if (p < 1) { if (a > 0) pagina(i - 1, true, Math.max(0.004, a), 0.35 * (1 - a)); else pagina(i - 1, false, Math.max(0.004, -a), 0.35 * (1 + a)); }
  } },
  rafaga: { grupo: 'moda', nombre: 'Ráfaga', nota: 'Diez fotos por segundo', corte: 'corte', dur: 0.1, mov: 'quieta' },
  movil: { grupo: 'moda', nombre: 'Galería', nota: 'Las miniaturas corren sobre la foto', dur: 1.25, tr: 0.3, zoom: 1.05, cerca: 6, ajustes: [['tam', 'Tamaño de las miniaturas', 5, 20, 10, ' %'], ['sitio', 'Posición', [['centro', 'Centro'], ['abajo', 'Abajo']], 'centro']], pinta(c, k) {
    const { W, H, i, n, local, tr, d, aj } = k, a = Math.max(W, H * 0.7) * (aj.tam / 100), hueco = a * 0.09, y = aj.sitio === 'abajo' ? H * 0.86 : H / 2, av = i - (i ? 1 - frena(local / Math.min(tr, d[i] * 0.7)) : 0); llena(c, k.q(i), 0, 0, W, H); c.save(); sombra(c, a * 0.25, a * 0.06, 0.45); for (let j = Math.max(0, i - 6); j <= Math.min(n - 1, i + 6); j++) { const x = W / 2 + (j - av) * (a + hueco); if (x < -a || x > W + a) continue; const s = a * (1 + 0.28 * Math.max(0, 1 - Math.abs(j - av))); llena(c, k.q(j), x - s / 2, y - s / 2, s, s); if (j === i) { c.save(); c.shadowColor = 'transparent'; c.strokeStyle = '#fff'; c.lineWidth = a * 0.035; c.strokeRect(x - s / 2, y - s / 2, s, s); c.restore(); } } c.restore();
  } },
  pulso: { grupo: 'moda', nombre: 'Al golpe', nota: 'Las fotos cambian y laten con el ritmo de tu música', corte: 'golpe', dur: 1, zoom: 1.2, late: true, ajustes: [['fuerza', 'Fuerza del latido', 0, 100, 50, ' %']] },
  prisma: { grupo: 'moda', nombre: 'Prisma', nota: 'El cristal separa los colores en cada cambio', corte: 'prisma', mov: 'leve', dur: 1.6 },
  caleidoscopio: { grupo: 'moda', nombre: 'Caleidoscopio', nota: 'La imagen se multiplica y gira al cambiar', corte: 'caleidoscopio', mov: 'leve', dur: 1.9 },
  arcoiris: { grupo: 'limpio', nombre: 'Arcoíris', nota: 'Una franja de luz trae la foto nueva', corte: 'arcoiris', mov: 'leve', dur: 1.9 },
  antes: { grupo: 'limpio', nombre: 'Antes y después', nota: 'Cada foto sin revelar y, luego, revelada', dur: 2.6, tr: 0.35, sin: true, zoom: 1.06, ajustes: [['modo', 'Cambio', [['barrido', 'Barrido'], ['golpe', 'De golpe'], ['mitad', 'Mitades']], 'barrido'], ['rotulos', 'Rótulos', [[true, 'Sí'], [false, 'No']], true]], pinta(c, k) {
    const { W, H, i, local, tr, d, aj, e } = k, una = (j, u) => {
      const q = k.q(j), p = aj.modo === 'mitad' ? 0.5 : aj.modo === 'golpe' ? (u < 0.42 ? 0 : 1) : ambos((u - 0.26) / 0.44), x = W * p, z = { z: 1 + 0.04 * u }; llena(c, q, 0, 0, W, H, z); if (p < 1) { c.save(); c.beginPath(); c.rect(x, 0, W - x, H); c.clip(); llena(c, q && { ...q, im: q.sin ?? q.im }, 0, 0, W, H, z); c.restore(); } if (p > 0 && p < 1) { c.fillStyle = '#fff'; c.fillRect(x - W * 0.0025, 0, W * 0.005, H); }
      if (aj.rotulos) for (const [t, a, izq] of [['Antes', lim((1 - p) * 4), false], ['Después', lim(p * 4), true]]) conAlfa(c, a, () => { const px = Math.min(W, H) * 0.036; c.font = `600 ${px}px "${e.fuente ?? 'Segoe UI'}", "Segoe UI", sans-serif`; c.textBaseline = 'middle'; const w = c.measureText(t).width + px * 1.3, m = Math.min(W, H) * 0.05, cx = izq ? m : W - m - w; c.fillStyle = 'rgba(12,10,8,.5)'; c.beginPath(); c.roundRect(cx, H - m - px * 1.9, w, px * 1.9, px * 0.95); c.fill(); c.fillStyle = '#fff'; c.fillText(t, cx + px * 0.65, H - m - px * 0.92); });
    }; if (i && local < tr) { una(i - 1, 1); conAlfa(c, suave(local / tr), () => una(i, 0)); } else una(i, lim((local - (i ? tr : 0)) / (d[i] - (i ? tr : 0))));
  } },
  lento: { grupo: 'limpio', nombre: 'Movimiento lento', nota: 'Paneo suave con fundidos', corte: 'fundido', mov: 'auto', dur: 3.2, zoom: 1.2 },
  golpe: { grupo: 'limpio', nombre: 'Cortes', nota: 'Cambios secos con un pequeño golpe', corte: 'golpe', dur: 0.6, zoom: 1.12 },
  encoger: { grupo: 'limpio', nombre: 'Encoger', nota: 'Cada foto se encoge y deja ver la siguiente', corte: 'encoger', mov: 'leve', dur: 2 },
  empuje: { grupo: 'limpio', nombre: 'Empuje', nota: 'Una foto empuja a la otra', corte: 'empuje', mov: 'leve', dur: 1.5 },
  partir: { grupo: 'limpio', nombre: 'Abrir en dos', nota: 'La foto se parte y aparece la siguiente', corte: 'partir', mov: 'leve', dur: 1.6 },
  persiana: { grupo: 'limpio', nombre: 'Persiana', nota: 'La foto nueva entra por franjas', corte: 'persiana', mov: 'leve', dur: 1.8 },
  destello: { grupo: 'limpio', nombre: 'Destello', nota: 'Un flash blanco en cada cambio', corte: 'destello', mov: 'leve', dur: 1.2 },
  folioscopio: { grupo: 'pelicula', nombre: 'Folioscopio', nota: 'Hojas que pasan muy deprisa', dur: 0.2, tr: 0.1, escala: 0.8, pinta(c, k) {
    const { W, H, i, local, d, e } = k, p = W / H, w = Math.min(W * 0.78, H * 0.62 * (p > 1 ? 1.5 : 0.8)), h = p > 1 ? w / 1.5 : w / 0.8, x = (W - w) / 2, y = (H - h) / 2, b = w * 0.035, r = azar(i + 11); c.fillStyle = e.fondo; c.fillRect(0, 0, W, H);
    c.save(); sombra(c, w * 0.09, w * 0.04); c.fillStyle = '#efece4'; c.fillRect(x, y, w, h + w * 0.03); c.restore(); for (let q = 6; q > 0; q--) { c.fillStyle = q % 2 ? '#e2ded4' : '#f7f4ec'; c.fillRect(x + q * 0.4, y + h - 2, w - q * 0.8, q * w * 0.0045 + 2); } const hoja = (j, ty = 0) => { c.fillStyle = '#fbfaf6'; c.fillRect(x, y + ty, w, h); llena(c, k.q(j), x + b, y + b * 2 + ty, w - 2 * b, h - 3 * b); }; hoja(i);
    const f = lim(local / Math.min(0.16, d[i] * 0.85)); if (i && f < 1) { const s = Math.cos((f * Math.PI) / 2); c.save(); c.translate(0, y); c.transform(1, 0, (r() - 0.5) * 0.05 * f, s, 0, 0); c.translate(0, -y); hoja(i - 1); c.fillStyle = `rgba(0,0,0,${0.28 * f})`; c.fillRect(x, y, w, h); c.restore(); } c.fillStyle = '#2c2a27'; c.fillRect(x - w * 0.008, y - w * 0.022, w * 1.016, w * 0.045);
  } },
  carrete: { grupo: 'pelicula', nombre: 'Carrete', nota: 'Una tira de película que avanza', dur: 1.5, tr: 0.5, escala: 0.8, cerca: 3, pinta(c, k) {
    const { W, H, i, local, d, e } = k, ver = W < H, h = ver ? Math.min(H * 0.5, W * 0.98 / 0.80) : H * 0.62, prop = ver ? 0.8 : 1.5, w = h * prop, paso = w * 1.045, alto = h / 0.72, av = i + (i < k.n - 1 ? ambos((local - d[i] + 0.55) / 0.55) : 0), x0 = W / 2 - av * paso; c.fillStyle = e.fondo; c.fillRect(0, 0, W, H); c.save(); c.translate(W / 2, H / 2); c.rotate(ver ? -0.045 : -0.02); c.translate(-W / 2, -H / 2); const y = (H - h) / 2, ini = x0 - paso * 4.5; c.save(); sombra(c, h * 0.09, h * 0.035); c.fillStyle = '#14110f'; c.fillRect(-W, (H - alto) / 2, W * 3, alto); c.restore(); bandaPelicula(c, ini, (H - alto) / 2, paso * (k.n + 8), alto, -3, k.n + 8); for (let j = Math.max(0, i - 3); j <= Math.min(k.n - 1, i + 3); j++) llena(c, k.q(j), x0 + j * paso - w / 2, y, w, h); c.restore();
  } },
  velado: { grupo: 'pelicula', nombre: 'Película velada', nota: 'La luz quema el cambio de foto', corte: 'velado', mov: 'leve', dur: 1.8 },
  rodar: { grupo: 'pelicula', nombre: 'Imagen que rueda', nota: 'Como un televisor antiguo', corte: 'rodar', dur: 1.4 },
  proyector: { grupo: 'pelicula', nombre: 'Proyector', nota: 'Parpadeo, temblor y polvo de cine casero', dur: 1.4, tr: 0.14, zoom: 1.06, pinta(c, k) {
    const { W, H, i, local, tr, t } = k, n = Math.floor(t * 18), r = azar(n * 7 + 1), ox = (r() - 0.5) * W * 0.006, oy = (r() - 0.5) * H * 0.007, m = Math.min(W, H) * 0.035, luz = 0.9 + r() * 0.12; c.fillStyle = '#0b0907'; c.fillRect(0, 0, W, H); c.save(); c.beginPath(); c.roundRect(m + ox * 0.3, m + oy * 0.3, W - 2 * m, H - 2 * m, m * 1.5); c.clip(); const p = i && local < tr ? 1 - local / tr : 0; llena(c, k.q(i), ox, oy + H * p, W, H, { z: 1.05 }); if (p) { llena(c, k.q(i - 1), ox, oy - H * (1 - p), W, H, { z: 1.05 }); c.fillStyle = '#0b0907'; c.fillRect(0, oy + H * p - H * 0.012, W, H * 0.024); }
    c.globalCompositeOperation = 'multiply'; c.fillStyle = '#ffe9c9'; c.fillRect(0, 0, W, H); c.globalCompositeOperation = 'source-over'; c.fillStyle = luz < 1 ? `rgba(0,0,0,${(1 - luz) * 1.4})` : `rgba(255,240,215,${(luz - 1) * 1.4})`; c.fillRect(0, 0, W, H); for (let q = 0; q < 5; q++) { const x = r() * W, y = r() * H, s = W * (0.001 + r() * 0.004); c.fillStyle = r() < 0.5 ? 'rgba(15,10,6,.75)' : 'rgba(255,250,235,.65)'; c.beginPath(); c.ellipse(x, y, s, s * (0.4 + r()), r() * 3, 0, 7); c.fill(); } const raya = azar(Math.floor(t * 2.5) + 5), x = raya() * W; if (raya() < 0.6) { c.strokeStyle = 'rgba(255,248,230,.22)'; c.lineWidth = W * 0.0012; c.beginPath(); c.moveTo(x + ox, 0); c.lineTo(x + ox * 3, H); c.stroke(); } const g = c.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.4, W / 2, H / 2, Math.hypot(W, H) * 0.56); g.addColorStop(0, 'rgba(20,8,0,0)'); g.addColorStop(1, 'rgba(20,8,0,.55)'); c.fillStyle = g; c.fillRect(0, 0, W, H); c.restore();
  } },
  copias: { grupo: 'pelicula', nombre: 'Copias en la mesa', nota: 'Las fotos caen una sobre otra', dur: 1.1, tr: 0.35, escala: 0.8, antes: 9, pinta(c, k) { const { W, H, i, local, e } = k, lado = Math.min(W, H) * 0.74; c.fillStyle = e.fondo; c.fillRect(0, 0, W, H); for (let j = Math.max(0, i - 9); j <= i; j++) { const r = azar(j * 13 + 5), cx = W / 2 + (r() - 0.5) * W * 0.26, cy = H / 2 + (r() - 0.5) * H * 0.34, g = (r() - 0.5) * 0.34; if (j < i) copia(c, k.q(j), cx, cy, lado, g); else { const p = frena(local / 0.38); conAlfa(c, p * 2, () => copia(c, k.q(j), cx, cy - (1 - p) * H * 0.05, lado, g + (1 - p) * 0.12, 1 + 0.35 * (1 - p))); } } } },
  rejilla: { grupo: 'limpio', nombre: 'Mosaico', nota: 'Una rejilla que va cambiando', dur: 0.8, tr: 0.45, escala: 0.62, antes: 6, despues: 6, pinta(c, k) {
    const { W, H, i, local, e, n } = k, [C, F] = W / H < 0.85 ? [2, 3] : W / H > 1.2 ? [3, 2] : [2, 2], N = C * F, m = Math.min(W, H) * 0.018, w = (W - m * (C + 1)) / C, h = (H - m * (F + 1)) / F, orden = N === 6 ? [0, 3, 4, 1, 2, 5] : [0, 3, 1, 2]; c.fillStyle = e.fondo; c.fillRect(0, 0, W, H);
    for (let s = 0; s < N; s++) { const p = orden[s], x = m + (p % C) * (w + m), y = m + Math.floor(p / C) * (h + m), j = i - ((((i - s) % N) + N) % N), nuevo = j === i; const vieja = nuevo ? j - N : j; c.save(); c.beginPath(); c.rect(x, y, w, h); c.clip(); if (vieja >= 0) llena(c, k.q(vieja), x, y, w, h); else if (!nuevo) { const f = frena(local / 0.45); c.fillStyle = claro(e.fondo) ? 'rgba(0,0,0,.07)' : 'rgba(255,255,255,.07)'; c.fillRect(x, y, w, h * (i ? 1 : f)); } if (nuevo && j < n) { const f = ambos(local / Math.min(0.45, k.d[i] * 0.8)); c.beginPath(); c.rect(x, y + h * (1 - f), w, h * f); c.clip(); llena(c, k.q(j), x, y + h * 0.18 * (1 - f), w, h, { z: 1.12 - 0.12 * f }); } c.restore(); }
  } },
  diapositivas: { grupo: 'pelicula', nombre: 'Diapositivas', nota: 'Proyectadas en la pared, con su cambio', dur: 2, tr: 0.42, escala: 0.94, pinta(c, k) {
    const { W, H, i, local, tr, t } = k, m = Math.min(W, H) * 0.075, w = W - 2 * m, h = H - 2 * m; c.fillStyle = '#17130f'; c.fillRect(0, 0, W, H); const p = i && local < tr ? local / tr : 1, j = p < 0.45 ? i - 1 : i, f = p < 0.45 ? 1 - ambos(p / 0.45) : ambos((p - 0.45) / 0.55), y = m + (p < 0.45 ? -(1 - f) * H * 0.9 : (1 - f) * H * 0.9), luz = 0.97 + 0.03 * Math.sin(t * 41); const g = c.createRadialGradient(W / 2, H / 2, 0, W / 2, H / 2, Math.hypot(W, H) * 0.62); g.addColorStop(0, `rgba(255,226,180,${0.24 + 0.4 * (1 - f)})`); g.addColorStop(1, 'rgba(255,226,180,0)'); c.fillStyle = g; c.fillRect(0, 0, W, H); c.save(); c.beginPath(); c.roundRect(m, m, w, h, m * 0.32); c.clip(); c.fillStyle = `rgba(255,236,204,${0.55 * (1 - f)})`; c.fillRect(m, m, w, h); c.globalAlpha = luz; c.beginPath(); c.rect(m, y, w, h); c.clip(); llena(c, k.q(j), m, y, w, h); c.globalAlpha = 1; const v = c.createRadialGradient(W / 2, H / 2, Math.min(w, h) * 0.35, W / 2, H / 2, Math.hypot(w, h) * 0.6); v.addColorStop(0, 'rgba(255,214,160,.05)'); v.addColorStop(1, 'rgba(30,14,0,.38)'); c.fillStyle = v; c.fillRect(m, m, w, h); c.restore();
  } },
  profundidad: { grupo: 'limpio', nombre: 'Profundidad', nota: 'El sujeto se acerca más que el fondo', dur: 2.6, tr: 0.7, zoom: 1.2, ia: true, pinta(c, k) { const { W, H, i, local, tr, d } = k, una = (j, a) => { const v = (k.t - k.S[j]) / (d[j] + tr), s = k.sil(j), l = j % 2 ? -1 : 1; conAlfa(c, a, () => { llena(c, k.q(j), 0, 0, W, H, { z: 1.05 + 0.03 * v, dx: -0.3 * l * (v - 0.5) }); if (s) { const z = 1.015 + 0.11 * suave(v); c.save(); c.translate(W / 2, H * 0.72); c.scale(z, z); c.translate(-W / 2 + l * W * 0.012 * v, -H * 0.72); llena(c, k.q(j), 0, 0, W, H, { z: 1.05, solo: s.solo }); c.restore(); } }); }; if (i && local < tr) { una(i - 1, 1); una(i, suave(local / tr)); } else una(i, 1); } },
  partida: { grupo: 'limpio', nombre: 'Pantalla partida', nota: 'Dos mitades que cambian por turnos', dur: 1, tr: 0.45, escala: 0.75, antes: 3, despues: 1, pinta(c, k) { const { W, H, i, local, e, n } = k, ver = W < H, m = Math.min(W, H) * 0.012; c.fillStyle = e.fondo; c.fillRect(0, 0, W, H); for (const s of [0, 1]) { const j = i % 2 === s ? i : i - 1, [x, y, w, h] = ver ? [0, s * (H + m) / 2, W, (H - m) / 2] : [s * (W + m) / 2, 0, (W - m) / 2, H], a = j < 0 ? Math.min(1, n - 1) : j, p = j === i && i > 1 && local < 0.45 ? 1 - ambos(local / 0.45) : 0, l = s ? -1 : 1; c.save(); c.beginPath(); c.rect(x, y, w, h); c.clip(); const dx = ver ? w * p * l : 0, dy = ver ? 0 : h * p * l; llena(c, k.q(a), x + dx, y + dy, w, h); if (p) llena(c, k.q(j - 2), x + dx - (ver ? w * l : 0), y + dy - (ver ? 0 : h * l), w, h); c.restore(); } } },
};
/** Arranque de cada clip y duración total. */
export const tiempos = (clips) => { let t = 0; const S = clips.map((q) => { const s = t; t += q.dur; return s; }); return { S, total: t }; };
export const GRUPOS = [['moda', 'De moda'], ['limpio', 'Limpias'], ['pelicula', 'Película']];
/** Clips que hacen falta para pintar el clip `i`. */
export const vecinos = (p, i, n) => { const a = p.corte ? 3 : p.antes ?? p.cerca ?? 1, b = p.despues ?? p.cerca ?? 1; return Array.from({ length: a + b + 1 }, (_, j) => i - a + j).filter((j) => j >= 0 && j < n); };
/** ¿Hace falta el sujeto recortado del clip `j`? */
export const conSujeto = (V, j) => { const p = PLANTILLAS[V.plantilla]; if (p?.corte && V.textos?.some((x) => x.detras) && !V.oculto?.textos) { const { S } = tiempos(V.clips), fin = S[j] + V.clips[j].dur + 1.2; if (V.textos.some((x) => x.detras && x.de < fin && x.a > S[j])) return true; } return !!(p?.ia && !p.corte) || (!!p?.corte && !!CORTES[V.clips[j]?.corte ?? p.corte]?.ia && j > 0); };
const HONDO = 3, guardados = new Map();
/** Pinta el clip `i` de una plantilla a pantalla completa, con su transición. */
function aPantalla(c, k, i, local, hondo) {
  const { V, W, H, d, p: P } = k, q = V.clips[i], Q = k.q(i), foto = (x = 0, y = 0, w = W, h = H, o = {}) => {
    const u = lim(local / d[i]), m = { ...movimiento(q.mov || P.mov || 'quieta', u, i), u: Q?.fijo ?? u, ...o }; if (P.late) m.z = (m.z ?? 1) * (1 + 0.16 * (k.aj.fuerza / 100) * k.latido); llena(c, Q, x, y, w, h, m); if (o.solo || !k.tras) return;
    // Los textos que van detrás de la persona viajan con la foto, y encima se vuelve a pintar el sujeto.
    c.save(); c.beginPath(); c.rect(x, y, w, h); c.clip(); c.translate(x, y); c.scale(w / W, h / H); k.tras.pinta(c); c.restore(); const s = k.sil?.(i); if (s) llena(c, Q, x, y, w, h, { ...m, solo: s.solo });
  };
  const id = i ? (CORTES[q.corte] ? q.corte : P.corte) : 'corte', T = CORTES[id], tr = Math.min(T.tr, d[i] * 0.72); if (!i || !tr || (local >= tr && !T.queda) || hondo >= HONDO) return foto();
  T.pinta(c, { ...k, i, local, tr, p: lim(local / tr), aj: valores(T.ajustes, V.aj?.[id]), B: foto, A: (x = 0, y = 0, w = W, h = H) => { const l = final(c, k, i - 1, hondo + 1); c.drawImage(l, x, y, w, h); }, silueta: () => k.sil(i),
    sitio: (R, enAnterior) => k.hueco?.(enAnterior ? i - 1 : i, R) ?? [i % 2 ? 0.09 : 0.91 - R, 0.12] });
}
/** Cómo queda el clip `j` justo al terminar, en un lienzo aparte. Se guarda mientras nada cambie. */
function final(c, k, j, hondo) {
  const s = Math.abs(c.getTransform().a) || 1, w = Math.max(2, Math.round(k.W * s)), h = Math.max(2, Math.round(k.H * s)), clave = `${k.V.id} ${hondo} ${j % 4} ${w}`, usa = []; for (let g = j; g >= Math.max(0, j - HONDO + hondo); g--) { const im = k.q(g)?.im; usa.push(k.V.clips[g], im ? `${im.videoWidth || im.width} ${im.currentTime ?? ''}` : 0, k.sil && k.V.clips[g + 1]?.corte === 'alejar' ? 1 : 0, k.hueco?.(g, 0.2)); } const firma = JSON.stringify([j, w, h, k.V.plantilla, k.V.aj, usa, k.tras?.firma, k.p.late ? Math.round(k.latido * 60) : 0]);
  let x = guardados.get(clave); if (x?.firma === firma) return x.l; if (!x) { x = { l: new OffscreenCanvas(w, h) }; guardados.set(clave, x); if (guardados.size > 10) guardados.delete(guardados.keys().next().value); } if (x.l.width !== w || x.l.height !== h) { x.l.width = w; x.l.height = h; } x.firma = firma; const g = x.l.getContext('2d', { alpha: false }); g.setTransform(w / k.W, 0, 0, h / k.H, 0, 0); g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high'; g.fillStyle = k.V.e.fondo; g.fillRect(0, 0, k.W, k.H); aPantalla(g, k, j, k.d[j], hondo); return x.l;
}
/** Suelta los lienzos guardados. */
export const olvidarFinales = () => guardados.clear();
/** Cuánto late la imagen en el instante `t`: 1 justo en un golpe y enseguida menos. Sin música, dos golpes por segundo. */
export function latido(golpes, t) { let a = -1; if (golpes?.length) { for (const g of golpes) { if (g > t) break; a = g; } } else a = Math.floor(t * 2) / 2; return a < 0 ? 0 : Math.exp(-7 * (t - a)); }
/**
 * Pinta el instante `t`. `trae.clip(j)` da { im, f } y, si los hay, `f2`, `centro`, `fijo` y `sin`, la foto sin revelar; `trae.sil(j)`, la
 * silueta o null; `trae.tras`, los textos que van detrás de la persona, y `trae.golpes`, los de la música.
 */
export function pintarCuadro(c, V, t, W, H, trae) {
  c.imageSmoothingEnabled = true; c.imageSmoothingQuality = 'high'; c.fillStyle = V.e.fondo; c.fillRect(0, 0, W, H); const n = V.clips.length; if (!n) return; const { S, total } = tiempos(V.clips), T = Math.min(Math.max(0, t), total - 1e-4); let i = S.findIndex((s, j) => T >= s && T < s + V.clips[j].dur); if (i < 0) i = n - 1; const id = PLANTILLAS[V.plantilla] ? V.plantilla : 'lento', p = PLANTILLAS[id], d = V.clips.map((q) => q.dur), local = T - S[i];
  const k = { V, p, t: T, i, n, u: local / d[i], local, tr: Math.min(p.tr ?? 0, d[i] * 0.7), S, d, W, H, e: V.e, aj: valores(p.ajustes, V.aj?.[id]), q: (j) => (j >= 0 && j < n ? trae.clip(j) : null), sil: trae.sil, hueco: trae.hueco, tras: trae.tras, latido: p.late ? latido(trae.golpes, T) : 0 };
  c.save(); c.beginPath(); c.rect(0, 0, W, H); c.clip(); if (p.corte) aPantalla(c, k, i, local, 0); else p.pinta(c, k); c.restore(); trae.efectos?.(c, T);
  const fin = V.fundido ? suave((T - total + V.fundido) / V.fundido) : 0, ini = V.fundido ? 1 - suave(T / Math.min(0.4, V.fundido)) : 0, a = Math.max(fin, ini); if (a > 0) { c.fillStyle = `rgba(0,0,0,${a})`; c.fillRect(0, 0, W, H); }
}
/** Parte del texto que deja ver las palabras enteras que tocan. */
function porPalabras(t, p) { const l = [...t.matchAll(/\S+/g)], n = Math.min(l.length, 1 + Math.floor(lim(p) * l.length)); return n ? (l[n - 1].index + l[n - 1][0].length - 0.5) / t.length : 1; }
/** Entradas que se reparten entre letras o renglones: necesitan más tiempo. */
const REPARTIDAS = ['letras', 'mascara', 'espacio', 'barrido'];
/** Segundos que tarda en entrar si el usuario no ha elegido otros. */
export const entradaDe = (x) => { const L = x.a - x.de; return REPARTIDAS.includes(x.anima) ? Math.min(1, L * 0.45) : Math.min(0.5, L / 3); };
/**
 * Cómo se ve un texto o una pieza en el instante `t`: opacidad, desplazamiento, escala y parte escrita. Los títulos animados añaden
 * `foco` (desenfoque, de 0 a 1) o lo que entiende `dibujarTexto`: `letra`, `abre`, `tapa` y `barre`.
 */
export function animar(x, t) {
  const v = t - x.de, r = x.a - t; if (v < 0 || r < 0) return null; const L = x.a - x.de, E = Math.max(0.001, Math.min(x.en ?? entradaDe(x), L)), a = lim(v / E), z = lim(r / Math.max(0.001, Math.min(x.sal ?? Math.min(0.5, L / 3), L))), q = { alfa: 1, dy: 0, parte: 1, esc: 1 }, sale = suave(z), ambas = Math.min(suave(a), sale);
  switch (x.anima ?? 'aparece') {
    case 'nada': return q;
    case 'escribe': return { ...q, alfa: z, parte: lim(v / Math.max(0.3, Math.min(2.2, L * 0.55))) };
    case 'sube': return { ...q, alfa: ambas, dy: (1 - frena(a)) * 0.045 - (1 - frena(z)) * 0.03 };
    case 'salta': return { ...q, alfa: Math.min(lim(a * 2.5), sale), esc: 0.7 + 0.3 * frena(a) + 0.06 * Math.sin(a * Math.PI) };
    case 'palabras': return { ...q, alfa: z, parte: porPalabras(x.t ?? '', v / Math.max(0.4, L * 0.75)) };
    case 'letras': return { ...q, alfa: sale, letra: (i, n) => { const p = frena((a - (i / Math.max(1, n)) * 0.6) / 0.4); return { a: p, dy: (1 - p) * 0.55 }; } };
    case 'mascara': return { ...q, alfa: lim(z * 3), tapa: (i, n) => { const s = n > 1 ? (i / (n - 1)) * 0.4 : 0; return 1 - frena((a - s) / (n > 1 ? 0.6 : 1)) - (1 - frena(z)); } };
    case 'foco': return { ...q, alfa: ambas, foco: 1 - ambas, esc: 1 + 0.05 * (1 - frena(a)) };
    case 'espacio': return { ...q, alfa: ambas, abre: 0.55 * (1 - frena(a)) + 0.1 };
    case 'barrido': return { ...q, barre: Math.min(ambos(a), ambos(z)) };
    default: return { ...q, alfa: ambas };
  }
}
