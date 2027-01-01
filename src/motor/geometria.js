// Encuadre: de un píxel de la foto acabada a un píxel del archivo original.
import { mulM } from './curva.js';

const T = (x, y) => [1, 0, x, 0, 1, y, 0, 0, 1];
const VUELTA = [[1, 0, 0, 0, 1, 0, 0, 0, 1], [0, 1, 0, -1, 0, 0, 0, 0, 1], [-1, 0, 0, 0, -1, 0, 0, 0, 1], [0, -1, 0, 1, 0, 0, 0, 0, 1]];
const cadena = (...m) => m.reduce((a, b) => mulM(a, b));

/** Tamaño de la foto ya girada, antes de recortar. */
export const orientada = (a, w, h) => (a.giro % 2 ? [h, w] : [w, h]);

/** { M, w, h }: matriz 3×3 (por filas) de salida a original, y tamaño de salida. */
export function encuadre(a, w, h) {
  const [ow, oh] = orientada(a, w, h), [x, y, cw, ch] = a.recorte ?? [0, 0, 1, 1];
  const t = (a.angulo * Math.PI) / 180, c = Math.cos(t), s = Math.sin(t), estira = 2 ** (-(a.aspecto ?? 0) / 250);
  const M = cadena(
    T(w / 2, h / 2), [a.voltear ? -1 : 1, 0, 0, 0, 1, 0, 0, 0, 1], VUELTA[a.giro % 4], [c, s, 0, -s, c, 0, 0, 0, 1], [estira, 0, 0, 0, 1 / estira, 0, 0, 0, 1],
    [1, 0, 0, 0, 1, 0, (a.perspH / 100) * 0.7 / ow, (a.perspV / 100) * 0.7 / oh, 1],
    T(x * ow - ow / 2, y * oh - oh / 2),
  );
  return { M, w: Math.max(1, Math.round(cw * ow)), h: Math.max(1, Math.round(ch * oh)) };
}
export function aplicar(M, x, y) {
  const z = M[6] * x + M[7] * y + M[8];
  return [(M[0] * x + M[1] * y + M[2]) / z, (M[3] * x + M[4] * y + M[5]) / z];
}

const recta = (a) => !a.angulo && !a.perspV && !a.perspH && !a.aspecto;
export function cabe(a, w, h) {
  const e = encuadre(a, w, h), m = 0.75;
  return [[0, 0], [e.w, 0], [0, e.h], [e.w, e.h]].every(([x, y]) => {
    if (e.M[6] * x + e.M[7] * y + e.M[8] <= 0) return false;
    const [u, v] = aplicar(e.M, x, y);
    return u >= -m && v >= -m && u <= w + m && v <= h + m;
  });
}
/** Encoge el recorte lo justo para que no asomen esquinas vacías al enderezar o corregir la perspectiva. */
export function ajustarRecorte(a, w, h) {
  const r = a.recorte ?? [0, 0, 1, 1];
  if (cabe({ ...a, recorte: r }, w, h)) return a;
  let [cx, cy] = [r[0] + r[2] / 2, r[1] + r[3] / 2];
  const con = (k, q = 1) => {       // k: tamaño; q: cuánto conserva su sitio (0 = al centro)
    const x = 0.5 + (cx - 0.5) * q, y = 0.5 + (cy - 0.5) * q;
    return { ...a, recorte: [x - (r[2] * k) / 2, y - (r[3] * k) / 2, r[2] * k, r[3] * k] };
  };
  let q = 1;
  while (q > 0 && !cabe(con(0.05, q), w, h)) q = Math.max(0, q - 0.05);
  let bajo = 0.05, alto = 1;
  for (let i = 0; i < 24; i++) { const k = (bajo + alto) / 2; if (cabe(con(k, q), w, h)) bajo = k; else alto = k; }
  return con(bajo, q);
}
/** Mayor recorte de una proporción (ancho / alto en píxeles). Si sobra alto, quita más de abajo: las cabezas suelen estar arriba. */
export function recorteDe(a, w, h, proporcion) {
  if (!proporcion) return ajustarRecorte({ ...a, recorte: recta(a) ? null : [0, 0, 1, 1] }, w, h);
  const [ow, oh] = orientada(a, w, h), p = proporcion / (ow / oh);
  const cw = Math.min(1, p), ch = Math.min(1, 1 / p);
  return ajustarRecorte({ ...a, recorte: [(1 - cw) / 2, (1 - ch) * 0.35, cw, ch] }, w, h);
}

// ---- Lente (modelos de Lensfun) ----
export const LENTE_NULA = { a: 0, b: 0, c: 0, d: 1, e: 0, tcaR: [1, 0, 0], tcaB: [1, 0, 0], vin: [0, 0, 0], recorteCamara: 1, recorteLente: 1 };
/**
 * Une el perfil medido con los ajustes manuales. Radio 1 = mitad del lado corto (distorsión) o
 * media diagonal (viñeteo), en el sensor con el que se midió la lente.
 */
export function lente(perfil, a, w, h) {
  const p = a.lente && perfil ? perfil : LENTE_NULA, k = -a.distorsion / 1000;
  if (p === LENTE_NULA && !k && !a.aberracion && !a.vinLente) return null;
  const f = p.recorteLente / p.recorteCamara, corto = Math.min(w, h) / 2;
  const q = [p.a, p.b + k, p.c, p.d - k, p.e];
  const factor = (r) => q[3] + r * (q[2] + r * (q[1] + r * (q[0] + r * q[4])));
  let z = 1;
  for (let i = 0; i <= 16; i++) {
    for (const [x, y] of [[(i / 16) * w / 2, h / 2], [w / 2, (i / 16) * h / 2]]) z = Math.max(z, factor((Math.hypot(x, y) / corto) * f));
  }
  const ab = a.aberracion / 40000;
  return {
    q, escala: 1 / z, radio: f / corto, radioVin: f / Math.hypot(w / 2, h / 2),
    tcaR: [p.tcaR[0] + ab, p.tcaR[1], p.tcaR[2]], tcaB: [p.tcaB[0] - ab, p.tcaB[1], p.tcaB[2]],
    vin: [p.vin[0] - a.vinLente / 200, p.vin[1], p.vin[2]],
  };
}

/** De un punto de la foto encuadrada (píxeles) a su sitio en el archivo (0 a 1), lente incluida. */
export function aFuente(e, L, w, h, x, y) {
  let [u, v] = aplicar(e.M, x, y);
  if (L) {
    const cx = (u - w / 2) * L.escala, cy = (v - h / 2) * L.escala, r = Math.hypot(cx, cy) * L.radio, q = L.q;
    const f = q[3] + r * (q[2] + r * (q[1] + r * (q[0] + r * q[4])));
    u = w / 2 + cx * f; v = h / 2 + cy * f;
  }
  return [u / w, v / h];
}
