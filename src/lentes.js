// Busca el perfil de la lente en la base de Lensfun y lo interpola a la focal y apertura de la foto.
let base;
const cargar = () => (base ??= fetch(new URL('./lentes/lentes.json', import.meta.url)).then((r) => r.json()));
const limpia = (s) => s.toLowerCase().replace(/(\d),(\d)/g, '$1.$2').replace(/corporation|corp\.|co\.,? ?ltd\.?|imaging/g, '').replace(/f\/?\s?(\d)/g, 'f$1').replace(/[^a-z0-9.]+/g, ' ').trim();
const fichas = (s) => limpia(s).replace(/(\d)\s?mm/g, '$1mm').replace(/([a-z])(\d)/g, '$1 $2').replace(/(\d)([a-z])/g, '$1 $2').split(' ').filter((x) => x && x !== 'mm' && x !== 'lens');

/** 0 a 1: qué parte de las palabras y números coincide en los dos sentidos. */
export function parecido(a, b) {
  const x = fichas(a), y = [...fichas(b)], n = y.length; let ok = 0;
  for (const f of x) { const i = y.indexOf(f); if (i >= 0) { y.splice(i, 1); ok++; } }
  return x.length && n ? (2 * ok) / (x.length + n) : 0;
}
/** Focales que dice el nombre de una lente, como «24-70» o «50». */
const focales = (s) => { const m = /(\d+(?:[.,]\d+)?)(?:\s*(?:mm)?\s*[-–]\s*(\d+(?:[.,]\d+)?))?\s*mm/i.exec(s); return m && [m[1], m[2] ?? m[1]].map((x) => +x.replace(',', '.')); };
/** Dos lentes con focales distintas no son la misma, por mucho que se parezcan sus nombres. */
export function mismaFocal(a, b) { const x = focales(a), y = focales(b); return !x || !y || x.every((v, i) => Math.abs(v - y[i]) <= 0.6); }
function entre(tabla, focal) {
  if (!tabla.length) return null;
  let i = tabla.findIndex((t) => t[0] >= focal);
  if (i < 0) return tabla.at(-1).slice(1);
  if (!i) return tabla[0].slice(1);
  const [a, b] = [tabla[i - 1], tabla[i]], k = (focal - a[0]) / (b[0] - a[0]);
  return a.slice(1).map((v, j) => v + (b[j + 1] - v) * k);
}
export function perfilEn([marca, modelo, recorte, , dist, tca, vin], recorteCamara, focal, apertura) {
  const d = entre(dist, focal) ?? [0, 0, 0, 1, 0], t = entre(tca, focal) ?? [1, 0, 0, 1, 0, 0];
  let v = [0, 0, 0];
  if (vin.length) {
    // Primero la apertura dentro de cada focal medida, y luego la focal.
    const focales = [...new Set(vin.map((x) => x[0]))].map((f) => [f, ...entre(vin.filter((x) => x[0] === f).map((x) => x.slice(1)), apertura || 8)]);
    v = entre(focales, focal);
  }
  return { nombre: modelo.startsWith(marca) ? modelo : `${marca} ${modelo}`, a: d[0], b: d[1], c: d[2], d: d[3], e: d[4], tcaR: t.slice(0, 3), tcaB: t.slice(3), vin: v, recorteCamara, recorteLente: recorte };
}
/** Polinomio Σ cₖ·x^eₖ que mejor pasa por los puntos (mínimos cuadrados). */
function ajustarPolinomio(xs, ys, es) {
  const n = es.length, m = es.map((a) => [...es.map((b) => xs.reduce((s, x) => s + x ** (a + b), 0)), xs.reduce((s, x, i) => s + ys[i] * x ** a, 0)]);
  for (let i = 0; i < n; i++) {
    let p = i; for (let j = i + 1; j < n; j++) if (Math.abs(m[j][i]) > Math.abs(m[p][i])) p = j;
    [m[i], m[p]] = [m[p], m[i]];
    for (let j = 0; j < n; j++) if (j !== i) { const k = m[j][i] / m[i][i]; for (let q = i; q <= n; q++) m[j][q] -= k * m[i][q]; }
  }
  return m.map((f, i) => f[n] / f[i]);
}
/**
 * Perfil a partir de lo que una cámara Sony guarda en el RAW: 16 medidas del centro a la esquina, hechas para
 * esa toma. Sirve para cualquier lente con contactos, también las que aún no están en Lensfun.
 *
 * Con la compensación de sombreado activada, el RAW ya trae aclarada la mitad de la caída de luz, en pasos: se ve
 * en que el ruido de las esquinas crece justo eso. Entonces aquí solo se corrige la otra mitad.
 *
 * La primera medida es el centro exacto y la última, la esquina del encuadre de la cámara, que es un poco más
 * pequeño que el RAW. LightCraft lo comprobó contra el programa de Sony: docs/sony-lens-corrections.md.
 */
/** La unidad de la tabla cambia de un cuerpo a otro: solo en estos está comprobada. */
export const cuerpoComprobado = (modelo = '') => /^ILCE-7(RM4A?|M3)$/i.test(modelo.trim());
const ENCUADRE_SONY = 0.9933;
export function perfilDeCamara({ distorsion, aberracion, vineteo, vineteoHecho }, w, h, nombre = '') {
  const R = Math.hypot(w, h) / Math.min(w, h), xs = distorsion.map((_, i) => (i / (distorsion.length - 1)) * ENCUADRE_SONY);
  const corto = (c, e) => c.map((v, i) => v / R ** e[i]);      // de media diagonal a medio lado corto
  const [d, c, b, a, e] = corto(ajustarPolinomio(xs, distorsion.map((v) => 1 + v / 2 ** 14), [0, 1, 2, 3, 4]), [0, 1, 2, 3, 4]);
  const tca = (l) => corto(ajustarPolinomio(xs, l.map((v) => 1 + v / 2 ** 21), [0, 1, 2]), [0, 1, 2]);
  const luz = vineteo.map((v) => (vineteoHecho ? 2 : 4) ** (0.5 - 2 ** (v / 2 ** 13 - 1)) - 1), vin = ajustarPolinomio(xs, luz, [2, 4, 6]);
  return { nombre: nombre ? `${nombre}, con los datos de la cámara` : 'Con los datos de la cámara', deCamara: true, a, b, c, d, e, tcaR: tca(aberracion.slice(0, 16)), tcaB: tca(aberracion.slice(16)), vin, recorteCamara: 1, recorteLente: 1 };
}
/** Perfil de la lente de una foto, o null si no hay uno fiable. */
export async function buscarPerfil({ marca = '', modelo = '', objetivo, focal, apertura }) {
  if (!focal) return null;
  const { camaras, lentes } = await cargar();
  let cam = null, mejor = 0.7;
  for (const [k, v] of Object.entries(camaras)) { const p = parecido(`${marca} ${modelo}`, k.replace('|', ' ')); if (p > mejor || (p === 1 && !cam)) { mejor = p; cam = v; } }
  if (!cam) return null;
  // Entre medidas de la misma lente se prefiere la que cubre todo el sensor de esta cámara y más se le ajusta.
  const cubre = (q) => (q[2] <= cam[0] * 1.04 ? 1 : -1) - Math.abs(Math.log(q[2] / cam[0]));
  let l = null, m = 0.72;
  for (const q of lentes) {
    const monta = q[3].includes(cam[1]);
    const fija = /^[a-z]/.test(cam[1]);      // compactas: la lente va unida a la cámara
    if (fija ? !monta : !objetivo || !mismaFocal(objetivo, q[1])) continue;
    const p = fija ? 0.8 + 0.2 * parecido(modelo, q[1]) - (/with|conv|\+/i.test(q[1]) ? 0.3 : 0) : parecido(objetivo, `${q[0]} ${q[1]}`) + (monta ? 0.06 : 0);
    if (p > m + 1e-9 || (l && Math.abs(p - m) <= 1e-9 && cubre(q) > cubre(l))) { m = p; l = q; }
  }
  return l && perfilEn(l, cam[0], focal, apertura);
}
