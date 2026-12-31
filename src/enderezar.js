// Busca en la foto líneas que deberían ser horizontales o verticales y calcula cómo ponerlas rectas.
import { encuadre } from './motor/geometria.js';

function inversa(M) {
  const [a, b, c, d, e, f, g, h, i] = M, A = e * i - f * h, B = f * g - d * i, C = d * h - e * g, D = 1 / (a * A + b * B + c * C);
  return [A * D, (c * h - b * i) * D, (b * f - c * e) * D, B * D, (a * i - c * g) * D, (c * d - a * f) * D, C * D, (b * g - a * h) * D, (a * e - b * d) * D];
}
/** Bordes de la imagen: [x, y, dirección x, dirección y, peso]. Solo los más marcados. */
export function bordes({ data, width: w, height: h }, tope = 9000) {
  const g = new Float32Array(w * h); for (let i = 0; i < g.length; i++) g[i] = Math.sqrt(0.2126 * data[i * 4] + 0.7152 * data[i * 4 + 1] + 0.0722 * data[i * 4 + 2]);
  const s = new Float32Array(w * h); for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) { const i = y * w + x; s[i] = (4 * g[i] + 2 * (g[i - 1] + g[i + 1] + g[i - w] + g[i + w]) + g[i - w - 1] + g[i - w + 1] + g[i + w - 1] + g[i + w + 1]) / 16; }
  const l = [];
  for (let y = 4; y < h - 4; y++) for (let x = 4; x < w - 4; x++) {
    const i = y * w + x, a = s[i + 1 - w] + 2 * s[i + 1] + s[i + 1 + w] - s[i - 1 - w] - 2 * s[i - 1] - s[i - 1 + w], b = s[i + w - 1] + 2 * s[i + w] + s[i + w + 1] - s[i - w - 1] - 2 * s[i - w] - s[i - w + 1], m = Math.hypot(a, b);
    if (m > 0.9) l.push([x + 0.5, y + 0.5, -b / m, a / m, Math.min(m, 8)]);
  }
  return l.length <= tope ? l : l.sort((p, q) => q[4] - p[4]).slice(0, tope);
}
/** Cuánto se amontonan en rectas los bordes `eje` ('h' o 'v') si la foto se encuadra con `a`. */
function nota(l, a, w, h, eje, ancho) {
  const I = inversa(encuadre({ giro: 0, voltear: false, angulo: 0, perspV: 0, perspH: 0, aspecto: 0, recorte: null, ...a }, w, h).M), n = Math.ceil((eje === 'h' ? h : w) * 1.6), c = new Float32Array(n + 2), lejos = eje === 'h' ? h * 0.3 : w * 0.3;
  let todo = 0;
  for (const [x, y, dx, dy, m] of l) {
    const z = I[6] * x + I[7] * y + I[8]; if (z <= 0) continue; const u = (I[0] * x + I[1] * y + I[2]) / z, v = (I[3] * x + I[4] * y + I[5]) / z;
    const tu = I[0] * dx + I[1] * dy - u * (I[6] * dx + I[7] * dy), tv = I[3] * dx + I[4] * dy - v * (I[6] * dx + I[7] * dy), t = Math.hypot(tu, tv), fuera = Math.abs(eje === 'h' ? tv : tu) / t;
    const p = m * Math.exp(-((fuera / ancho) ** 2)); if (p < 0.01) continue;
    const q = (eje === 'h' ? v : u) + lejos, k = Math.floor(q); if (k < 0 || k >= n) continue; c[k] += p * (1 - q + k); c[k + 1] += p * (q - k); todo += p;
  }
  let s = 0; for (const v of c) s += v * v; return { s, todo };
}
/** Busca de lo grueso a lo fino. `ejes`: { campo: [desde, hasta, pasos] }. */
function buscar(ejes, f) {
  let x = Object.fromEntries(Object.keys(ejes).map((k) => [k, 0])); const campos = Object.entries(ejes); let mejor = f(x);
  const prueba = (y) => { const s = f(y); if (s > mejor) { mejor = s; x = y; } };
  const rejilla = (i, y) => { if (i === campos.length) return prueba(y); const [k, [a, b, n]] = campos[i]; for (let j = 0; j <= n; j++) rejilla(i + 1, { ...y, [k]: a + ((b - a) * j) / n }); };
  rejilla(0, {});
  for (let paso = 0.5; paso > 0.008; paso *= 0.5) for (const [k, [a, b, n]] of campos) { const d = ((b - a) / n) * paso, c = x; prueba({ ...c, [k]: c[k] - d }); prueba({ ...c, [k]: c[k] + d }); }
  return { x, mejor };
}
/**
 * `modo`: 'horizonte', 'verticales' o 'ambos'. `img` es la foto ya girada pero sin enderezar.
 * Devuelve { angulo, perspV, perspH } o null si no hay líneas en las que confiar.
 */
export function enderezar(img, modo) {
  const { width: w, height: h } = img, l = bordes(img); if (l.length < 60) return null;
  const G = 0.09, H = (a) => nota(l, a, w, h, 'h', G).s / h, V = (a) => nota(l, a, w, h, 'v', G).s / w;
  const fiable = (f, x, eje) => { const n = nota(l, x, w, h, eje, G), giros = [-9, -6, 6, 9].map((d) => f({ ...x, angulo: (x.angulo ?? 0) + d })).sort((a, b) => a - b); return n.todo > (eje === 'h' ? w : h) * 0.35 && f(x) > 1.35 * ((giros[1] + giros[2]) / 2); };
  let x = {};
  if (modo === 'horizonte') { x = buscar({ angulo: [-14, 14, 56] }, H).x; if (!fiable(H, x, 'h')) return null; }
  else if (modo === 'verticales') { x = buscar({ angulo: [-10, 10, 20], perspV: [-60, 60, 12] }, V).x; if (!fiable(V, x, 'v')) return null; }
  else { x = buscar({ angulo: [-10, 10, 20], perspV: [-60, 60, 12] }, (a) => V(a) + 0.3 * H(a)).x; if (!fiable(V, x, 'v')) return null; const y = buscar({ perspH: [-50, 50, 20] }, (a) => H({ ...x, ...a })).x; x = { ...x, ...y }; if (!fiable(H, x, 'h')) x.perspH = 0; }
  return { angulo: +(x.angulo ?? 0).toFixed(1), perspV: Math.round(x.perspV ?? 0), perspH: Math.round(x.perspH ?? 0) };
}
/** Ángulo que pone recta una línea dibujada, hacia el eje más cercano. */
export function conRegla(angulo, dx, dy) { let f = (Math.atan2(dy, dx) * 180) / Math.PI; f -= 90 * Math.round(f / 90); return +Math.min(45, Math.max(-45, angulo - f)).toFixed(1); }
