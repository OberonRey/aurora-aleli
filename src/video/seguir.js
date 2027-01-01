// Seguir a una persona: dónde está en cada momento, a partir de la máscara que da el modelo de sujeto.
/** Punto de interés de una máscara de `w` × `h`, de 0 a 1: la cabeza y el pecho del sujeto. Null si casi no hay sujeto. */
export function centroDe(d, w, h) {
  const fila = new Float64Array(h); let area = 0, ancha = 0; for (let y = 0; y < h; y++) { let s = 0; for (let x = 0; x < w; x++) if (d[y * w + x] > 0.5) s++; fila[y] = s; area += s; ancha = Math.max(ancha, s); } if (area < w * h * 0.004) return null;
  const a = fila.findIndex((v) => v > ancha * 0.06), z = fila.findLastIndex((v) => v > ancha * 0.06), hasta = a + (z - a) * 0.45; let n = 0, sx = 0; for (let y = a; y <= hasta; y++) for (let x = 0; x < w; x++) if (d[y * w + x] > 0.5) { n++; sx += x; } return n ? [(sx / n + 0.5) / w, (a + (z - a) * 0.3) / h] : null;
}
/** Quita los temblores de un recorrido [[segundo, x, y], …] sin mover sus extremos. */
export function suaviza(l, veces = 3) { for (let k = 0; k < veces; k++) l = l.map((p, i) => (i && i < l.length - 1 ? [p[0], (l[i - 1][1] + 2 * p[1] + l[i + 1][1]) / 4, (l[i - 1][2] + 2 * p[2] + l[i + 1][2]) / 4] : p)); return l.map((p) => p.map((v) => +v.toFixed(4))); }
/** Punto del recorrido en el segundo `t`, sin esquinas al pasar de un punto a otro. */
export function enPista(l, t) { let i = l.findIndex((p) => p[0] > t); if (i < 0) return l.at(-1).slice(1); if (!i) return l[0].slice(1); const [a, b] = [l[i - 1], l[i]], u = (t - a[0]) / (b[0] - a[0]); const p = l[i - 2] ?? a, n = l[i + 1] ?? b; return [1, 2].map((k) => { const m0 = (b[k] - p[k]) / 2, m1 = (n[k] - a[k]) / 2, u2 = u * u, u3 = u2 * u; return (2 * u3 - 3 * u2 + 1) * a[k] + (u3 - 2 * u2 + u) * m0 + (3 * u2 - 2 * u3) * b[k] + (u3 - u2) * m1; }); }
