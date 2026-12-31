// Tablas de color .cube.
/** Lee una tabla de color .cube de una o tres dimensiones. */
export function leerCube(texto) {
  let n = 0, uno = false, min = [0, 0, 0], max = [1, 1, 1]; const v = [];
  for (const l of texto.split(/\r?\n/)) {
    const q = l.trim(); if (!q || q[0] === '#') continue; const p = q.split(/\s+/);
    if (/^LUT_3D_SIZE$/i.test(p[0])) n = +p[1]; else if (/^LUT_1D_SIZE$/i.test(p[0])) { n = +p[1]; uno = true; } else if (/^DOMAIN_MIN$/i.test(p[0])) min = p.slice(1, 4).map(Number); else if (/^DOMAIN_MAX$/i.test(p[0])) max = p.slice(1, 4).map(Number);
    else if (/^[-+.\d]/.test(p[0]) && p.length >= 3) v.push(+p[0], +p[1], +p[2]);
  }
  if (!(n >= 2) || (!uno && n > 65) || (uno && n > 65536) || v.length !== (uno ? n : n ** 3) * 3 || !v.every(Number.isFinite)) throw new Error('El archivo .cube no es válido o está incompleto.');
  if (min.some((x) => x !== 0) || max.some((x) => x !== 1)) throw new Error('Esta tabla .cube trabaja fuera del rango normal y no se puede usar aquí.');
  const N = uno ? 33 : n, d = new Uint16Array(N ** 3 * 3), en = (k, x) => { const f = x * (n - 1), i = Math.min(n - 2, Math.floor(f)); return v[i * 3 + k] + (v[(i + 1) * 3 + k] - v[i * 3 + k]) * (f - i); };
  if (uno) for (let i = 0, o = 0; i < N ** 3; i++) for (const [k, x] of [[0, i % N], [1, Math.floor(i / N) % N], [2, Math.floor(i / N / N)]]) d[o++] = Math.round(Math.min(1, Math.max(0, en(k, x / (N - 1)))) * 65535);
  else for (let i = 0; i < d.length; i++) d[i] = Math.round(Math.min(1, Math.max(0, v[i])) * 65535);
  return { n: N, d };
}
