// Una lámina: fotos, textos y dibujo sobre un papel. La comparten las publicaciones, los collages y el vídeo.
import { azar } from './capa.js';
import { cajas, enteras, repartos } from './rejillas.js';

export const ESTILO = { fondo: '#ffffff', margen: 0, hueco: 1.2, radio: 0, fuente: 'Sitka Banner', tinta: '#ffffff' };
export const nuevaLamina = (prop = 0.8) => ({ prop, modo: 'rejilla', arbol: 0, fotos: [], textos: [], trazos: [], semilla: 1 });
export const claro = (h) => parseInt(h.slice(1, 3), 16) * 0.3 + parseInt(h.slice(3, 5), 16) * 0.59 + parseInt(h.slice(5, 7), 16) * 0.11 > 140;
export const TEXTO = { t: 'Tu texto', x: 0.5, y: 0.5, tam: 9, fuente: '', peso: 400, color: '', al: 'center', giro: 0, ancho: 0.86, inter: 1.12, detras: false, linea: null, fondo: '' };

/** Trozo de foto que se ve en una caja, con el encuadre elegido. */
export function ventana(im, w, h, f = {}) { const k = Math.max(w / im.width, h / im.height) * (f.z ?? 1), a = w / k, b = h / k; return [(im.width - a) * (f.ox ?? 0.5), (im.height - b) * (f.oy ?? 0.5), a, b]; }

// ---- Textos ----
const letra = (c, t, e, W) => { const px = (t.tam / 100) * W; c.font = `${t.peso ?? 400} ${px}px "${t.fuente || e.fuente}", "Segoe UI", sans-serif`; return px; };
export function renglones(c, texto, ancho) {
  const l = []; for (const b of texto.split('\n')) { let r = ''; for (const p of b.split(' ')) { const q = r ? `${r} ${p}` : p; if (r && c.measureText(q).width > ancho) { l.push(r); r = p; } else r = q; } l.push(r); } return l;
}
/** Suaviza un trazo hecho a mano y lo mide: devuelve punto y ángulo a cada distancia. */
export function recorrido(p, W, H) {
  let q = p.map(([x, y]) => [x * W, y * H]); for (let k = 0; k < 3; k++) q = q.map((v, i) => (i && i < q.length - 1 ? [(q[i - 1][0] + 2 * v[0] + q[i + 1][0]) / 4, (q[i - 1][1] + 2 * v[1] + q[i + 1][1]) / 4] : v));
  const s = [0]; for (let i = 1; i < q.length; i++) s.push(s[i - 1] + Math.hypot(q[i][0] - q[i - 1][0], q[i][1] - q[i - 1][1]));
  const en = (d) => { let i = s.findIndex((v) => v >= d); if (i < 1) i = i === 0 ? 1 : q.length - 1; const u = (d - s[i - 1]) / Math.max(1e-6, s[i] - s[i - 1]); return [q[i - 1][0] + (q[i][0] - q[i - 1][0]) * u, q[i - 1][1] + (q[i][1] - q[i - 1][1]) * u]; };
  return { largo: s.at(-1), en, tangente: (d, r) => { const a = en(Math.max(0, d - r)), b = en(Math.min(s.at(-1), d + r)); return Math.atan2(b[1] - a[1], b[0] - a[0]); } };
}
/**
 * Pinta un texto. `parte` de 0 a 1 enseña solo el principio, para animarlo. `o` mueve sus piezas: `letra(i, n)` da { a, dy } de cada
 * letra, `abre` separa las letras, `tapa(i, n)` baja cada renglón tras su borde y `barre` lo descubre de izquierda a derecha.
 */
export function dibujarTexto(c, t, e, W, H, parte = 1, o = {}) {
  if (!t.t) return; c.save(); let px = letra(c, t, e, W); c.fillStyle = t.color || e.tinta; c.textBaseline = 'alphabetic'; c.textAlign = 'left'; const n = Math.ceil(t.t.length * parte);
  if (t.linea?.length > 1) {
    const r = recorrido(t.linea, W, H), s = t.t.replace(/\n/g, ' '); let largo = c.measureText(s).width; if (largo > r.largo) { px *= r.largo / largo; c.font = c.font.replace(/[\d.]+px/, `${px}px`); largo = c.measureText(s).width; }
    let d = t.al === 'left' ? 0 : t.al === 'right' ? r.largo - largo : (r.largo - largo) / 2; const letras = [...s]; let antes = '';
    letras.forEach((g, i) => { if (i >= n) return; const a = c.measureText(antes).width; antes += g; const w = c.measureText(antes).width - a, m = d + a + w / 2, [x, y] = r.en(m), z = r.tangente(m, px * 0.45); c.save(); c.translate(x, y); c.rotate(z); c.fillText(g, -w / 2, px * 0.3); c.restore(); });
  } else {
    const l = renglones(c, t.t, t.ancho * W), alto = l.length * px * t.inter; c.translate(t.x * W, t.y * H); c.rotate((t.giro * Math.PI) / 180); let k = 0; const mueve = o.letra || o.abre, recorta = o.tapa || o.barre != null, N = t.t.length;
    l.forEach((s, i) => {
      const w = c.measureText(s).width, x = t.al === 'left' ? (-t.ancho * W) / 2 : t.al === 'right' ? (t.ancho * W) / 2 - w : -w / 2, y = -alto / 2 + i * px * t.inter; if (recorta) { c.save(); c.beginPath(); c.rect(x - px * 0.3, y - px * 0.06, (w + px * 0.6) * Math.max(0, o.barre ?? 1), px * t.inter + px * 0.12); c.clip(); if (o.tapa) c.translate(0, o.tapa(i, l.length) * px * t.inter * 1.1); } if (t.fondo && s) { c.save(); c.fillStyle = t.fondo; c.beginPath(); c.roundRect(x - px * 0.28, y + px * 0.02, w + px * 0.56, px * t.inter + 1, px * 0.12); c.fill(); c.restore(); }
      const ve = s.slice(0, Math.max(0, n - k)); const base = y + px * (0.84 + (t.inter - 1) / 2);
      if (ve && mueve) { const g = [...ve]; let antes = ''; g.forEach((q, j) => { const a = c.measureText(antes).width, m = o.letra?.(k + j, N) ?? { a: 1, dy: 0 }; antes += q; if (m.a <= 0) return; c.save(); c.globalAlpha *= m.a; c.fillText(q, x + a + (j - (g.length - 1) / 2) * (o.abre ?? 0) * px, base + m.dy * px); c.restore(); }); } else if (ve) c.fillText(ve, x, base); if (recorta) c.restore(); k += s.length + 1;
    });
  }
  c.restore();
}
/** Caja de un texto en píxeles: centro, tamaño y giro. */
export function cajaDe(c, t, e, W, H) {
  if (t.linea?.length > 1) { const x = t.linea.map((p) => p[0] * W), y = t.linea.map((p) => p[1] * H), m = (t.tam / 100) * W * 0.6, a = Math.min(...x) - m, b = Math.min(...y) - m; return { x: (a + Math.max(...x) + m) / 2, y: (b + Math.max(...y) + m) / 2, w: Math.max(...x) + m - a, h: Math.max(...y) + m - b, g: 0 }; }
  c.save(); const px = letra(c, t, e, W), l = renglones(c, t.t || ' ', t.ancho * W), w = Math.max(px, ...l.map((s) => c.measureText(s).width)); c.restore(); const u = t.al === 'center' ? 0 : ((t.ancho * W - w) / 2) * (t.al === 'left' ? -1 : 1), g = (t.giro * Math.PI) / 180;
  return { x: t.x * W + Math.cos(g) * u, y: t.y * H + Math.sin(g) * u, w: w + px * 0.3, h: l.length * px * t.inter, g };
}
export function dibujarTrazo(c, t, W, H) {
  if (!t.p?.length) return; c.save(); c.strokeStyle = t.c; c.globalAlpha = t.t === 'marcador' ? 0.45 : 1; c.lineWidth = (t.g / 1000) * W * (t.t === 'marcador' ? 3.2 : 1); c.lineCap = t.t === 'marcador' ? 'butt' : 'round'; c.lineJoin = 'round'; c.beginPath(); const p = t.p; c.moveTo(p[0][0] * W, p[0][1] * H); if (p.length === 1) c.lineTo(p[0][0] * W + 0.01, p[0][1] * H);
  for (let i = 1; i < p.length - 1; i++) c.quadraticCurveTo(p[i][0] * W, p[i][1] * H, ((p[i][0] + p[i + 1][0]) / 2) * W, ((p[i][1] + p[i + 1][1]) / 2) * H); if (p.length > 1) c.lineTo(p.at(-1)[0] * W, p.at(-1)[1] * H); c.stroke(); c.restore();
}

// ---- Fotos ----
/** Dónde va cada foto: { r: [x, y, w, h], g: giro, marco }. `prop(i)` da la proporción de la foto. */
export function sitios(l, e, W, H, prop) {
  const m = (e.margen / 100) * Math.min(W, H), hueco = (e.hueco / 100) * Math.min(W, H), area = [m, m, W - 2 * m, H - 2 * m], n = Math.max(1, l.fotos.length);
  if (l.modo === 'enteras' && l.fotos.length) return { sitios: enteras(l.fotos.map((_, i) => prop(i)), area, hueco).map((r) => ({ r })), cortes: [] };
  if (l.modo === 'contacto') {
    const cols = n <= 4 ? 2 : n <= 12 ? 4 : n <= 24 ? 5 : 6, filas = Math.ceil(n / cols), aw = area[2] / cols, alto = Math.min(area[3] / filas, aw * 0.86), y0 = area[1] + (area[3] - alto * filas) / 2, fw = Math.min(aw * 0.94, alto * 0.66 * 1.5), fh = fw / 1.5;
    return { sitios: Array.from({ length: n }, (_, i) => { const f = Math.floor(i / cols); return { r: [area[0] + (i % cols) * aw + (aw - fw) / 2, y0 + f * alto + (alto - fh) / 2, fw, fh] }; }), cortes: [], tiras: Array.from({ length: filas }, (_, f) => [area[0], y0 + f * alto + (alto - fh * 1.42) / 2, area[2], fh * 1.42, f * cols + 1, cols]) };
  }
  if (l.modo === 'mesa') {
    const r = azar(l.semilla), cols = Math.max(1, Math.round(Math.sqrt((n * W) / H))), filas = Math.ceil(n / cols), cw = area[2] / cols, ch = area[3] / filas, lado = Math.min(cw, ch) * (n === 1 ? 0.8 : 1.02);
    return { sitios: Array.from({ length: n }, (_, i) => { const f = Math.floor(i / cols), enFila = Math.min(cols, n - f * cols), p = l.fotos[i] ? prop(i) : 1, w = p >= 1 ? lado : lado * p, h = p >= 1 ? lado / p : lado, mv = l.fotos[i]?.m ?? [0, 0]; const cx = area[0] + ((i % cols) + 0.5 + (cols - enFila) / 2) * cw + (r() - 0.5) * cw * 0.14, cy = area[1] + (f + 0.5) * ch + (r() - 0.5) * ch * 0.14, g = ((r() - 0.5) * 15 * Math.PI) / 180; return { r: [cx - w / 2 + mv[0] * W, cy - h / 2 + mv[1] * H, w, h], g, copia: true }; }), cortes: [] };
  }
  const q = cajas(l.arbol, area, hueco); return { sitios: q.fotos.map((r) => ({ r })), cortes: q.cortes };
}
const enPieza = (c, s, f) => { c.save(); if (s.g) { c.translate(s.r[0] + s.r[2] / 2, s.r[1] + s.r[3] / 2); c.rotate(s.g); c.translate(-s.r[0] - s.r[2] / 2, -s.r[1] - s.r[3] / 2); } f(); c.restore(); };

/**
 * Pinta la lámina en W × H. `trae.imagen(id)` y `trae.silueta(id)` devuelven lo ya cargado o null.
 * `antes(c)` sustituye las fotos por otro fondo: así se pintan las tiras que cruzan varias láminas.
 */
export function pintarLamina(c, l, e, W, H, trae, { guias = false, fotos } = {}) {
  c.save(); c.beginPath(); c.rect(0, 0, W, H); c.clip(); c.fillStyle = e.fondo; c.fillRect(0, 0, W, H); c.imageSmoothingQuality = 'high';
  const radio = (e.radio / 100) * Math.min(W, H), detras = l.textos.filter((t) => t.detras), puesto = fotos ? fotos.sitios : null, S = puesto ?? sitios(l, e, W, H, (i) => { const im = trae.imagen(l.fotos[i].id); return im ? im.width / im.height : 1.5; }), P = puesto ?? S.sitios;
  if (S.tiras) for (const [x, y, w, h, n, cols] of S.tiras) bandaPelicula(c, x, y, w, h, n, cols);
  if (fotos) fotos.fondo?.(c);
  const una = (s, i, solo) => {
    const f = fotos ? s.f : l.fotos[i], im = f && trae.imagen(f.id), [x, y, w, h] = s.r;
    enPieza(c, s, () => {
      if (!solo && s.copia) { const m = Math.min(w, h) * 0.05, a = Math.abs(c.getTransform().a) + Math.abs(c.getTransform().b); c.save(); c.shadowColor = 'rgba(20,16,12,.38)'; c.shadowBlur = m * 0.9 * a; c.shadowOffsetY = m * 0.4 * a; c.fillStyle = '#fbfaf7'; c.fillRect(x - m, y - m, w + 2 * m, h + 2 * m + (s.pie ?? 0)); c.restore(); }
      c.beginPath(); c.roundRect(x, y, w, h, s.copia ? 0 : radio); c.clip();
      if (!im) { if (!solo && (guias || f)) { c.fillStyle = claro(e.fondo) ? '#dcdcdc' : '#3a3a3a'; c.fillRect(x, y, w, h); if (guias && !f) { c.strokeStyle = claro(e.fondo) ? '#8b8b8b' : '#9a9a9a'; const q = Math.min(w, h) * 0.07; c.lineWidth = Math.max(1, q * 0.12); c.beginPath(); c.moveTo(x + w / 2 - q, y + h / 2); c.lineTo(x + w / 2 + q, y + h / 2); c.moveTo(x + w / 2, y + h / 2 - q); c.lineTo(x + w / 2, y + h / 2 + q); c.stroke(); } } return; }
      const v = ventana(im, w, h, f);
      if (!solo) c.drawImage(im, ...v, x, y, w, h);
      else { const k = trae.silueta(f.id); if (!k) return; const q = c.getTransform().a, b = new OffscreenCanvas(Math.max(1, Math.round(w * Math.hypot(q, c.getTransform().b))), Math.max(1, Math.round(h * Math.hypot(q, c.getTransform().b)))), g = b.getContext('2d'), z = k.width / im.width; g.imageSmoothingQuality = 'high'; g.drawImage(k, v[0] * z, v[1] * z, v[2] * z, v[3] * z, 0, 0, b.width, b.height); g.globalCompositeOperation = 'source-in'; g.drawImage(im, ...v, 0, 0, b.width, b.height); c.drawImage(b, x, y, w, h); }
    });
  };
  P.forEach((s, i) => una(s, i, false));
  if (detras.length) { for (const t of detras) dibujarTexto(c, t, e, W, H); P.forEach((s, i) => una(s, i, true)); }
  for (const t of l.trazos) dibujarTrazo(c, t, W, H); for (const t of l.textos) if (!t.detras) dibujarTexto(c, t, e, W, H); c.restore(); return S;
}
/** Tira de película de 35 mm: base negra, perforaciones y números de fotograma. */
export function bandaPelicula(c, x, y, w, h, n0, cuantos, rotulo = 'AURORA 400') {
  const k = h / 35; c.save(); c.fillStyle = '#14110f'; c.fillRect(x, y, w, h); c.fillStyle = '#f1ede4'; const paso = 4.75 * k, N = Math.floor(w / paso), ini = x + (w - (N - 1) * paso) / 2; for (let i = 0; i < N; i++) for (const q of [y + 2 * k, y + h - 4 * k]) { c.beginPath(); c.roundRect(ini + i * paso - 1.4 * k, q, 2.8 * k, 2 * k, 0.5 * k); c.fill(); }
  c.fillStyle = '#e39a45'; c.font = `600 ${1.25 * k}px Bahnschrift, sans-serif`; c.textBaseline = 'middle'; const a = w / cuantos; for (let i = 0; i < cuantos; i++) { c.fillText(`${n0 + i}`, x + a * (i + 0.12), y + h - 1.05 * k); c.fillText(i % 2 ? `▸ ${n0 + i}A` : rotulo, x + a * (i + (i % 2 ? 0.55 : 0.3)), y + 1.1 * k); } c.restore();
}

/** Ajusta el reparto al número de fotos sin perder el que ya había si sigue valiendo. */
export function acomodar(l, contar) { const n = Math.max(1, l.fotos.length); if (contar(l.arbol) !== n) l.arbol = structuredClone(repartos(n)[0]); }

/**
 * Tira continua que cruza `n` láminas de anchura W: fotogramas de 35 mm o copias instantáneas.
 * Devuelve, para la lámina `i`, sus sitios y el fondo.
 */
export function tira(tipo, fotos, prop, n, W, H, e, i) {
  const peli = tipo === 'pelicula', total = n * W, hueco = peli ? 0.045 : 0.10, ps = fotos.map((_, k) => Math.min(1.6, Math.max(0.66, peli ? prop(k) : 0.82))), suma = ps.reduce((s, v) => s + v, 0) + hueco * (ps.length + 1), h = Math.min(H * (peli ? 0.62 : 0.6), total / suma);
  const largo = suma * h, sobra = Math.max(0, total - largo) / Math.max(1, ps.length + 1), alto = peli ? h / 0.70 : h; let x = hueco * h + sobra; const y = (H - (peli ? h : h * 1.16)) / 2, r = azar(7), S = fotos.map((f, k) => { const w = ps[k] * h, q = { f, r: [x - i * W, y + (peli ? 0 : (r() - 0.5) * H * 0.05), w, peli ? h : h * 1.0], g: peli ? 0 : ((r() - 0.5) * 7 * Math.PI) / 180, copia: !peli, pie: peli ? 0 : h * 0.16 }; x += w + hueco * h + sobra; return q; }).filter((q) => q.r[0] < W * 1.2 && q.r[0] + q.r[2] > -W * 0.2);
  return { sitios: S, fondo: peli ? (c) => { const q = y - (alto - h) / 2, c0 = Math.max(1, Math.round(total / (h * 1.5))); c.save(); c.shadowColor = 'rgba(0,0,0,.35)'; c.shadowBlur = H * 0.02 * c.getTransform().a; c.shadowOffsetY = H * 0.008 * c.getTransform().a; c.fillStyle = '#14110f'; c.fillRect(-i * W - 50, q, total + 100, alto); c.restore(); bandaPelicula(c, -i * W, q, total, alto, 1, c0); } : null };
}
