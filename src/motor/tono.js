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
/** Niveles de un canal: [negro, medio, blanco, salida oscura, salida clara], con el medio como gamma. */
export const nivel = ([n, g, b, sn, sb]) => (x) => sn + (sb - sn) * Math.min(1, Math.max(0, (x - n) / Math.max(b - n, 1e-3))) ** (1 / g);
/** RGBA de coma flotante, o null si no hay nada que aplicar. La cuarta columna es la curva de luz, que se aplica a la claridad y no a cada canal. */
export function tablaTono({ curvas, ruedas, niveles }) {
  if (!curvas && !ruedas && !niveles) return null;
  const nv = ['m', 'r', 'g', 'b'].map((c) => (niveles?.[c] ? nivel(niveles[c]) : (x) => x));
  const f = ['m', 'r', 'g', 'b'].map((c) => (curvas?.[c] ? monotona(curvas[c]) : (x) => x));
  const luz = curvas?.l ? monotona(curvas.l) : (x) => x;
  const cero = [0, 0, 0], q = { g: ruedas?.g ?? cero, s: ruedas?.s ?? cero, m: ruedas?.m ?? cero, a: ruedas?.a ?? cero };
  // El equilibrio reparte el tinte: hacia la derecha pesan más las luces; hacia la izquierda, las sombras.
  const todo = deRueda(q.g), peso = 2 ** (-(ruedas?.b?.[0] ?? 0) * 1.5), s = deRueda(q.s), m = deRueda(q.m), a = deRueda(q.a), t = new Float32Array(N_TONO * 4);
  for (let i = 0; i < N_TONO; i++) {
    const x0 = i / (N_TONO - 1);
    for (let k = 0; k < 3; k++) {
      const x = nv[0](nv[k + 1](x0)), w = peso === 1 ? x : x ** peso;
      const alza = (s[k] + q.s[2]) * 0.25, gana = 1 + (a[k] + q.a[2]) * 0.5, gamma = 2 ** ((m[k] + q.m[2]) * 1.0);
      const y = Math.max(0, (x + w * (gana - 1) + alza * (1 - w)) * (1 + todo[k] * 0.35 + q.g[2] * 0.4)) ** (1 / gamma);
      t[i * 4 + k] = Math.min(1, Math.max(0, f[0](Math.min(1, f[k + 1](Math.min(1, y))))));
    }
    t[i * 4 + 3] = Math.min(1, Math.max(0, luz(x0)));
  }
  return t;
}

/**
 * Primarios: [giro, saturación] del rojo, del verde y del azul (de -100 a 100). Devuelve la matriz sobre sRGB lineal.
 * Los grises no cambian: cada fila suma 1.
 */
export function deprimarios(p) {
  const M = [1, 0, 0, 0, 1, 0, 0, 0, 1]; if (!p) return M;
  const Y = [0.2126, 0.7152, 0.0722], fuera = [0, 0, 0];
  for (let k = 0; k < 3; k++) {
    const g = ((p[k * 2] ?? 0) / 100) * 0.42, s = 1 + ((p[k * 2 + 1] ?? 0) / 100) * 0.6, c = [0, 0, 0];
    // Giro del primario hacia su vecino, y acercarlo o alejarlo de su gris.
    c[k] = 1 - Math.abs(g); c[(k + (g > 0 ? 1 : 2)) % 3] += Math.abs(g);
    const y = c[0] * Y[0] + c[1] * Y[1] + c[2] * Y[2];
    for (let f = 0; f < 3; f++) { const v = y + (c[f] - y) * s; M[f * 3 + k] = v; fuera[f] += v; }
  }
  for (let f = 0; f < 3; f++) M[f * 3 + f] += 1 - fuera[f];      // el blanco vuelve a ser blanco
  return M;
}
