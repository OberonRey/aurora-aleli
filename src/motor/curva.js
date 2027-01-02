// Modelo de película en JavaScript. Es la misma cuenta que hace el shader:
// aquí se calibra cada película, se dibujan sus curvas y se prueba el resultado.

const GRIS = 0.18;
const BLANCO_ESCENA = 4;               // luz que corresponde al blanco de un JPG
const W2 = BLANCO_ESCENA ** 2;

// Par reversible: pantalla <-> escena. Da margen en las luces sin alterar la foto neutra.
export const aPantalla = (x) => (x * (1 + x / W2)) / (1 + x);
export const aEscena = (y) => (W2 / 2) * (y - 1 + Math.sqrt((1 - y) ** 2 + (4 * y) / W2));

// Curva típica de cámara, para deshacerla en un JPG antes de exponer una película con datos.
// El gris medio no se mueve y el blanco queda unos 3 pasos por encima.
const CAM_N = 1.7, CAM_K = 0.9, CAM_G = (0.18 * CAM_K) / (1 - 0.18 * CAM_K);
export const deCamara = (y) => GRIS * (((CAM_K * y) / (1 - CAM_K * y)) / CAM_G) ** (1 / CAM_N);

const softplus = (x) => (x > 30 ? x : Math.log1p(Math.exp(x)));

/** Matriz por filas a partir de los seis términos cruzados; cada fila suma 1. */
function cruzada([rg, rb, gr, gb, br, bg]) {
  return [1 - rg - rb, rg, rb, gr, 1 - gr - gb, gb, br, bg, 1 - br - bg];
}
export const mul = (m, v) => [0, 3, 6].map((i) => m[i] * v[0] + m[i + 1] * v[1] + m[i + 2] * v[2]);
export function mulM(a, b) {
  const r = [];
  for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) {
    r.push(a[i * 3] * b[j] + a[i * 3 + 1] * b[3 + j] + a[i * 3 + 2] * b[6 + j]);
  }
  return r;
}

function densidad(p, x) {
  return mul(p.sens, x).map((v, i) => {
    const h = Math.log2(Math.max(v, 1e-6) / GRIS) + p.vel[i];
    const t = p.pie[0] + p.pie[1] * softplus((h - p.pie[0]) / p.pie[1]);
    return p.gamma[i] * (p.hombro[0] - p.hombro[1] * softplus((p.hombro[0] - t) / p.hombro[1]));
  });
}
const pivote = (n) => GRIS ** n * ((1 - GRIS) / GRIS);
const copia = (u, n) => u ** n / (u ** n + pivote(n));
const copiaInv = (y, n) => (pivote(n) * (y / (1 - y))) ** (1 / n);

/** Número de 16 bits en coma flotante -> número normal. */
export function leerMedia(h) {
  const e = (h >> 10) & 31, m = h & 1023, s = h & 32768 ? -1 : 1;
  return s * (e ? 2 ** (e - 15) * (1 + m / 1024) : 2 ** -14 * (m / 1024));
}
function leerTabla(t, n, c) {
  const p = c.map((v) => Math.min(1, Math.max(0, v)) * (n - 1));
  const i = p.map((v) => Math.min(n - 2, Math.floor(v))), f = p.map((v, k) => v - i[k]);
  const r = [0, 0, 0];
  for (let q = 0; q < 8; q++) {
    const b = [q & 1, (q >> 1) & 1, q >> 2];
    const w = b.reduce((a, on, k) => a * (on ? f[k] : 1 - f[k]), 1);
    const o = (((i[2] + b[2]) * n + i[1] + b[1]) * n + i[0] + b[0]) * 3;
    for (let k = 0; k < 3; k++) r[k] += w * leerMedia(t[o + k]);
  }
  return r;
}
/** Separa un archivo de película en sus tres tablas. */
export function abrirTablas(meta, buffer) {
  const t = new Uint16Array(buffer), a = meta.na ** 3 * 3, b = a + meta.nb ** 3 * 3;
  return { ...meta, A: t.subarray(0, a), B: t.subarray(a, b), C: meta.nc ? t.subarray(b) : null };
}
/** Filtros de la ampliadora, en unidades Kodak: cuánto cambia la luz (log10) que recibe cada capa del papel. Medido en la simulación. */
export const filtros = (amarillo, magenta) => [0.0036 * amarillo + 0.0028 * magenta, 0.0027 * amarillo - 0.0058 * magenta, -0.0063 * amarillo + 0.0030 * magenta];
/** Los ocho papeles de `papeles.bin`: su tabla y, por cada película, cómo los ilumina su negativo. */
export function abrirPapeles(meta, buffer) {
  const t = new Uint16Array(buffer), nb = meta.nb ** 3 * 3, r = { base: {}, C: {}, B: {} }; let i = 0;
  for (const [k, p] of Object.entries(meta.papeles)) { const n = p.nc ** 3 * 3; r.base[p.base] = k; r.C[k] = { C: t.subarray(i, i += n), nc: p.nc, papelLuz: p.luz }; }
  for (const [id, l] of Object.entries(meta.peliculas)) { r.B[id] = {}; for (const [k, v] of Object.entries(l)) r.B[id][k] = { B: t.subarray(i, i += nb), nb: meta.nb, ajuste: v.ajuste, escaner: [...v.resta, v.escala] }; }
  return r;
}
/** La película `p` (de `abrirTablas`, con nombre de datos `id`) copiada en otro papel. Sin papel, o con el suyo, no cambia nada. */
export function sobrePapel(p, id, papel, papeles) {
  const b = papeles?.B[id]?.[papel]; if (!p?.nc || !b || papeles.base[p.papel] === papel) return p;
  return { ...p, ...papeles.C[papel], ...b, conPapel: papel };
}
const A_REC2020 = [0.6274039, 0.3292830, 0.0433131, 0.0690973, 0.9195404, 0.0113623, 0.0163914, 0.0880133, 0.8955953];
export function revelarDatos(m, x, copiaEV = 0, filtro = [0, 0, 0]) {
  const luz = mul(A_REC2020, x).map((v) => (m.nc ? v : v * 2 ** m.ajuste));
  const [lo, hi] = m.luz;
  const d = leerTabla(m.A, m.na, luz.map((v) => (Math.log2(Math.max(v, 0) / GRIS + 2 ** -9) - lo) / (hi - lo)));
  const s = leerTabla(m.B, m.nb, d.map((v, c) => (v - m.densidad[0][c]) / (m.densidad[1][c] - m.densidad[0][c])));
  if (!m.nc) return s.map((v) => 1 - Math.max(0, 1 - v) ** 2 ** copiaEV);
  const [e0, e1] = m.papelLuz;
  const y = leerTabla(m.C, m.nc, s.map((v, c) => (v + filtro[c] - (m.ajuste + copiaEV) * Math.log10(2) - e0) / (e1 - e0))), q = m.escaner;
  return q ? y.map((v, c) => Math.max(0, (v - q[c]) * q[3])) : y;
}

/** Calcula las luces de la copia para que gris y blanco caigan donde dice la película. */
export function preparar(peli) {
  if (peli.neutra) return { neutra: true };
  const p = {
    neutra: false,
    sens: peli.bn ? [...peli.bn, ...peli.bn, ...peli.bn] : cruzada(peli.sens),
    vel: peli.vel, gamma: peli.gamma, pie: peli.pie, hombro: peli.hombro,
    papel: peli.papel,
  };
  const k = peli.acop, r = (1 - k) / 3;
  p.acop = mulM([k + r, r, r, r, k + r, r, r, r, k + r], cruzada(peli.giro));

  const xg = aEscena(GRIS);
  const dGris = mul(p.acop, densidad(p, [xg, xg, xg]));
  const dBlanco = mul(p.acop, densidad(p, [BLANCO_ESCENA, BLANCO_ESCENA, BLANCO_ESCENA]));
  // El negro se ancla: sin luz, la copia da exactamente el negro de la película.
  const dNegro = mul(p.acop, densidad(p, [0, 0, 0]));
  p.luz = [0, 0, 0];
  p.escala = [1, 1, 1];
  p.negro = [0, 0, 0];
  for (let c = 0; c < 3; c++) {
    let des = 0, esc = 1, suelo = 0;
    for (let i = 0; i < 40; i++) {
      suelo = copia(GRIS * 2 ** (dNegro[c] - dGris[c] + des), p.papel);
      esc = (peli.blanco[c] - peli.negro[c]) / (copia(GRIS * 2 ** (dBlanco[c] - dGris[c] + des), p.papel) - suelo);
      des = Math.log2(copiaInv((peli.gris[c] - peli.negro[c]) / esc + suelo, p.papel) / GRIS);
    }
    p.luz[c] = des - dGris[c];
    p.escala[c] = esc;
    p.negro[c] = peli.negro[c] - esc * suelo;
  }
  return p;
}

/** Revela un color de escena (lineal) y devuelve color de pantalla (lineal). */
export function revelar(p, x, copiaEV = 0) {
  if (p.neutra) return x.map((v) => aPantalla(v * 2 ** copiaEV));
  const d = mul(p.acop, densidad(p, x));
  return d.map((v, c) => Math.max(0, p.negro[c] + p.escala[c] * copia(GRIS * 2 ** (v + p.luz[c] + copiaEV), p.papel)));
}

/**
 * Copia que hace el laboratorio con un negativo expuesto `ev` pasos de más o de menos: corrige casi todo el brillo del gris medio.
 * El resto del carácter (negros lavados y teñidos con poca luz, pastel con mucha) lo pone `caracter` en el sombreador, ajustado a ojo.
 * Una diapositiva no tiene copia que la salve, así que no se corrige.
 */
export function compensar(p, ev, datos) {
  if (!ev || p.neutra || (datos && !p.nc)) return 0;
  const y = (k, c) => { const x = Array(3).fill((datos ? GRIS : aEscena(GRIS)) * 2 ** k), v = (datos ? revelarDatos : revelar)(p, x, c); return 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2]; };
  const meta = y(0, 0); let a = -8, b = 8; const sube = y(ev, 1) > y(ev, -1); for (let i = 0; i < 24; i++) { const c = (a + b) / 2; if (y(ev, c) < meta === sube) a = c; else b = c; } return ((a + b) / 2) * (ev < 0 ? 0.66 : 0.9);
}

export const codificar = (v) => {
  const c = Math.min(1, Math.max(0, v));
  return c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055;
};
export const decodificar = (v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);

// ---- Espacios de color (primarios lineales, blanco D65) ----
export const IDENTIDAD = [1, 0, 0, 0, 1, 0, 0, 0, 1];
const SRGB_2020 = A_REC2020;
const P3_2020 = [0.7538330, 0.1985974, 0.0475696, 0.0457438, 0.9417772, 0.0124789, -0.0012103, 0.0176017, 0.9836086];
export function inversa(m) {
  const [a, b, c, d, e, f, g, h, i] = m, A = e * i - f * h, B = f * g - d * i, C = d * h - e * g;
  const k = 1 / (a * A + b * B + c * C);
  return [A, c * h - b * i, b * f - c * e, B, a * i - c * g, c * d - a * f, C, b * g - a * h, a * e - b * d].map((v) => v * k);
}
export const A_TRABAJO = { srgb: SRGB_2020, p3: P3_2020, rec2020: IDENTIDAD };

// ---- Balance de blancos: adaptación de Bradford a lo largo del locus de Planck ----
const RGB_XYZ = [0.4123908, 0.3575843, 0.1804808, 0.2126390, 0.7151687, 0.0721923, 0.0193308, 0.1191948, 0.9505322];
const XYZ_RGB = [3.2409699, -1.5373832, -0.4986108, -0.9692436, 1.8759675, 0.0415551, 0.0556301, -0.2039770, 1.0569715];
const BRAD = [0.8951, 0.2664, -0.1614, -0.7502, 1.7135, 0.0367, 0.0389, -0.0685, 1.0296];
const BRAD_INV = [0.9869929, -0.1470543, 0.1599627, 0.4323053, 0.5183603, 0.0492912, -0.0085287, 0.0400428, 0.9684867];

function blancoXYZ(mired, tinte) {
  const T = 1e6 / mired;                               // Krystek (1985), uv 1960
  const u = (0.860117757 + 1.54118254e-4 * T + 1.28641212e-7 * T * T) / (1 + 8.42420235e-4 * T + 7.08145163e-7 * T * T);
  let v = (0.317398726 + 4.22806245e-5 * T + 4.20481691e-8 * T * T) / (1 - 2.89741816e-5 * T + 1.61456053e-7 * T * T);
  v -= tinte;                                          // positivo = magenta
  const den = 2 * u - 8 * v + 4, x = (3 * u) / den, y = (2 * v) / den;
  return [x / y, 1, (1 - x - y) / y];
}
/** temperatura y tinte de -100 a 100. Derecha = más cálido / más magenta. */
export function balance(temperatura, tinte) {
  if (!temperatura && !tinte) return [1, 0, 0, 0, 1, 0, 0, 0, 1];
  const base = 1e6 / 6504;
  const a = mul(BRAD, blancoXYZ(base, 0));
  const b = mul(BRAD, blancoXYZ(base + temperatura * 0.9, tinte * 0.00022));
  const D = [b[0] / a[0], 0, 0, 0, b[1] / a[1], 0, 0, 0, b[2] / a[2]];
  const enSrgb = mulM(XYZ_RGB, mulM(BRAD_INV, mulM(D, mulM(BRAD, RGB_XYZ))));
  return mulM(SRGB_2020, mulM(enSrgb, inversa(SRGB_2020)));      // en el espacio de trabajo
}
