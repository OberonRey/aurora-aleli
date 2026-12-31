// Curvas y ruedas de color, resumidas en una tabla por canal que se aplica al final.

/** Interpolación monótona: pasa por todos los puntos sin ondas inesperadas. */
export function monotona(puntos) {
  const p = [...puntos].sort((a, b) => a[0] - b[0]), n = p.length;
  if (n < 2) return (x) => x;
  const d = [], m = [];
  for (let i = 0; i < n - 1; i++) d.push((p[i + 1][1] - p[i][1]) / Math.max(1e-6, p[i + 1][0] - p[i][0]));
  m.push(d[0]);
  for (let i = 1; i < n - 1; i++) m.push(d[i - 1] * d[i] <= 0 ? 0 : (2 * d[i - 1] * d[i]) / (d[i - 1] + d[i]));
  m.push(d[n - 2]);
  return (x) => {
    if (x <= p[0][0]) return p[0][1];
    if (x >= p[n - 1][0]) return p[n - 1][1];
    let i = 0; while (x > p[i + 1][0]) i++;
    const h = p[i + 1][0] - p[i][0], t = (x - p[i][0]) / h, t2 = t * t, t3 = t2 * t;
    return (2 * t3 - 3 * t2 + 1) * p[i][1] + (t3 - 2 * t2 + t) * h * m[i] + (3 * t2 - 2 * t3) * p[i + 1][1] + (t3 - t2) * h * m[i + 1];
  };
}

/** Posición en la rueda (x a la derecha, y hacia arriba) -> desvío por canal, sin cambiar la luz media. */
export function deRueda([x, y]) {
  const r = Math.hypot(x, y), t = Math.atan2(y, x), c = [0, 1, 2].map((k) => Math.cos(t - (k * 2 * Math.PI) / 3));
  const luma = 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
  return c.map((v) => r * (v - luma));
}

export const N_TONO = 1024;
/** RGBA de coma flotante, o null si no hay nada que aplicar. */
/** Niveles de un canal: [negro, medio, blanco, salida oscura, salida clara], con el medio como gamma. */
export const nivel = ([n, g, b, sn, sb]) => (x) => sn + (sb - sn) * Math.min(1, Math.max(0, (x - n) / Math.max(b - n, 1e-3))) ** (1 / g);
export function tablaTono({ curvas, ruedas, niveles }) {
  if (!curvas && !ruedas && !niveles) return null;
  const nv = ['m', 'r', 'g', 'b'].map((c) => (niveles?.[c] ? nivel(niveles[c]) : (x) => x));
  const f = ['m', 'r', 'g', 'b'].map((c) => (curvas?.[c] ? monotona(curvas[c]) : (x) => x));
  const cero = [0, 0, 0], q = { s: ruedas?.s ?? cero, m: ruedas?.m ?? cero, a: ruedas?.a ?? cero };
  const s = deRueda(q.s), m = deRueda(q.m), a = deRueda(q.a), t = new Float32Array(N_TONO * 4);
  for (let i = 0; i < N_TONO; i++) {
    const x0 = i / (N_TONO - 1);
    for (let k = 0; k < 3; k++) {
      const x = nv[0](nv[k + 1](x0));
      const alza = (s[k] + q.s[2]) * 0.25, gana = 1 + (a[k] + q.a[2]) * 0.5, gamma = 2 ** ((m[k] + q.m[2]) * 1.0);
      const y = Math.max(0, x * gana + alza * (1 - x)) ** (1 / gamma);
      t[i * 4 + k] = Math.min(1, Math.max(0, f[0](Math.min(1, f[k + 1](Math.min(1, y))))));
    }
    t[i * 4 + 3] = 1;
  }
  return t;
}
