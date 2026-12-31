// Busca el perfil de la lente en la base de Lensfun y lo interpola a la focal y apertura de la foto.
let base;
const cargar = () => (base ??= fetch(new URL('./lentes/lentes.json', import.meta.url)).then((r) => r.json()));
const limpia = (s) => s.toLowerCase().replace(/corporation|corp\.|co\.,? ?ltd\.?|imaging/g, '').replace(/f\/?\s?(\d)/g, 'f$1').replace(/[^a-z0-9.]+/g, ' ').trim();
const fichas = (s) => limpia(s).replace(/(\d)\s?mm/g, '$1mm').replace(/([a-z])(\d)/g, '$1 $2').replace(/(\d)([a-z])/g, '$1 $2').split(' ').filter((x) => x && x !== 'mm' && x !== 'lens');

/** 0 a 1: qué parte de las palabras y números coincide en los dos sentidos. */
export function parecido(a, b) {
  const x = fichas(a), y = [...fichas(b)], n = y.length; let ok = 0;
  for (const f of x) { const i = y.indexOf(f); if (i >= 0) { y.splice(i, 1); ok++; } }
  return x.length && n ? (2 * ok) / (x.length + n) : 0;
}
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
/** Perfil de la lente de una foto, o null si no hay uno fiable. */
export async function buscarPerfil({ marca = '', modelo = '', objetivo, focal, apertura }) {
  if (!focal) return null;
  const { camaras, lentes } = await cargar();
  let cam = null, mejor = 0.7;
  for (const [k, v] of Object.entries(camaras)) { const p = parecido(`${marca} ${modelo}`, k.replace('|', ' ')); if (p > mejor || (p === 1 && !cam)) { mejor = p; cam = v; } }
  if (!cam) return null;
  let l = null, m = 0.72;
  for (const q of lentes) {
    const monta = q[3].includes(cam[1]);
    const fija = /^[a-z]/.test(cam[1]);      // compactas: la lente va unida a la cámara
    if (fija ? !monta : !objetivo) continue;
    const p = fija ? 0.8 + 0.2 * parecido(modelo, q[1]) - (/with|conv/i.test(q[1]) ? 0.3 : 0) : parecido(objetivo, `${q[0]} ${q[1]}`) + (monta ? 0.06 : 0);
    if (p > m) { m = p; l = q; }
  }
  return l && perfilEn(l, cam[0], focal, apertura);
}
