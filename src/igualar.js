// Medir fotos ya reveladas para igualarlas entre sí, copiar el aire de una referencia o ajustar niveles.
const lin = Float32Array.from({ length: 256 }, (_, i) => (i / 255 <= 0.04045 ? i / 255 / 12.92 : ((i / 255 + 0.055) / 1.055) ** 2.4));
const lim = (v, a, b) => Math.min(b, Math.max(a, v));
/** sRGB de 8 bits -> claridad y color de OKLab. */
export function oklab(r, g, b) {
  r = lin[r]; g = lin[g]; b = lin[b];
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b), m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b), s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [0.2104542553 * l + 0.7936177850 * m - 0.0040720468 * s, 1.9779984951 * l - 2.4285922050 * m + 0.4505937099 * s, 0.0259040371 * l + 0.7827717662 * m - 0.8086757660 * s];
}

/** Valores por debajo de los que queda una parte `p` de la imagen, por canal, de 0 a 1. */
function cortes(img, canal, p) {
  const h = new Uint32Array(256), d = img.data; for (let i = 0; i < d.length; i += 4) h[canal < 0 ? Math.round(0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2]) : d[i + canal]]++;
  const n = d.length / 4; return p.map((q) => { let s = 0; for (let k = 0; k < 256; k++) if ((s += h[k]) >= q * n) return k / 255; return 1; });
}
/** Niveles automáticos: en RGB ajusta la luz; en un canal, solo ese. */
export function analizarNiveles(img, canal = 'm') {
  const [a, m, b] = cortes(img, 'rgb'.indexOf(canal), [0.004, 0.5, 0.996]), n = Math.min(a, 0.25), w = Math.max(b, 0.7), t = lim((m - n) / (w - n), 0.05, 0.95);
  const g = lim(Math.log(t) / Math.log(0.44), 0.5, 2), k = 1 + (g - 1) * 0.35;      // solo acerca el medio: una foto oscura a propósito sigue siéndolo
  if (n < 0.004 && w > 0.996 && Math.abs(k - 1) < 0.02) return null;
  return { [canal]: [+n.toFixed(4), +k.toFixed(3), +w.toFixed(4), 0, 1] };
}

/** Luz y color de una foto revelada. `caras`: [x, y, w, h] de 0 a 1 en la imagen; pesan más que el resto. */
export function medir(img, caras = []) {
  const { width: w, height: h, data: d } = img; let sL = 0, sA = 0, sB = 0, s = 0, sc = 0, cL = 0, cA = 0, cB = 0, cn = 0;
  for (let y = 0; y < h; y += 2) for (let x = 0; x < w; x += 2) {
    const i = (y * w + x) * 4, [L, a, b] = oklab(d[i], d[i + 1], d[i + 2]), u = x / w - 0.5, v = y / h - 0.5, quemado = d[i] > 250 && d[i + 1] > 250 && d[i + 2] > 250;
    const p = quemado || L < 0.04 ? 0.05 : Math.exp(-(u * u + v * v) * 2.2);
    sL += L * p; s += p;
    const c = Math.hypot(a, b), q = p * Math.exp(-((c / 0.07) ** 2)) * (L > 0.12 && L < 0.97 ? 1 : 0.05); sA += a * q; sB += b * q; sc += q;   // el color de la luz se lee en lo poco saturado
    if (!quemado && caras.some(([X, Y, W, H]) => Math.hypot((x / w - X - W / 2) / (W * 0.38), (y / h - Y - H * 0.55) / (H * 0.38)) < 1)) { cL += L; cA += a; cB += b; cn++; }
  }
  return { L: sL / s, a: sA / sc, b: sB / sc, cara: cn > 12 ? { L: cL / cn, a: cA / cn, b: cB / cn } : null };
}
const mediana = (v) => { const o = [...v].sort((a, b) => a - b), n = o.length; return n % 2 ? o[n >> 1] : (o[n / 2 - 1] + o[n / 2]) / 2; };
/** Punto común de una sesión. */
export function comun(medidas) {
  const de = (l) => ({ L: mediana(l.map((q) => q.L)), a: mediana(l.map((q) => q.a)), b: mediana(l.map((q) => q.b)) }), c = medidas.map((q) => q.cara).filter(Boolean);
  return { ...de(medidas), cara: c.length ? de(c) : null };
}
/**
 * Busca exposición, temperatura y tinte para que `revelar(ajustes)` se parezca al objetivo.
 * `revelar` devuelve la medida de la foto con esos ajustes: se resuelve con revelados reales, no con una fórmula.
 */
export function acercar(a, objetivo, revelar, { color = true } = {}) {
  const x = { exposicion: a.exposicion, temperatura: a.temperatura, tinte: a.tinte }, ini = { ...x }; let mejor = { ...x }, menos = Infinity;
  for (let k = 0; k < 6; k++) {
    const m = revelar({ ...a, ...x }), cara = m.cara && objetivo.cara, dL = cara ? 0.75 * (objetivo.cara.L - m.cara.L) + 0.25 * (objetivo.L - m.L) : objetivo.L - m.L;
    const da = cara ? 0.6 * (objetivo.cara.a - m.cara.a) + 0.4 * (objetivo.a - m.a) : objetivo.a - m.a, db = cara ? 0.6 * (objetivo.cara.b - m.cara.b) + 0.4 * (objetivo.b - m.b) : objetivo.b - m.b;
    const e = Math.abs(dL) + (color ? 2 * Math.hypot(da, db) : 0); if (e < menos) { menos = e; mejor = { ...x }; } if (e < 0.004) break;
    const h = { exposicion: 0.15, temperatura: 8, tinte: 8 }, J = Object.keys(h).map((q) => { if (q !== 'exposicion' && !color) return [0, 0, 0]; const r = revelar({ ...a, ...x, [q]: x[q] + h[q] }), k2 = m.cara && r.cara && objetivo.cara; const f = (z, c) => (k2 ? (c === 'L' ? 0.75 * z.cara.L + 0.25 * z.L : 0.6 * z.cara[c] + 0.4 * z[c]) : z[c]); return ['L', 'a', 'b'].map((c) => (f(r, c) - f(m, c)) / h[q]); });
    // La exposición corrige la luz; temperatura y tinte, el color.
    const [Je, Jt, Ji] = J, pe = Je[0] > 1e-4 ? dL / Je[0] : 0; x.exposicion = lim(x.exposicion + lim(pe, -1.2, 1.2), Math.max(-3, ini.exposicion - 2.5), Math.min(3, ini.exposicion + 2.5));
    if (color) { const D = Jt[1] * Ji[2] - Ji[1] * Jt[2]; if (Math.abs(D) > 1e-10) { x.temperatura = lim(x.temperatura + lim((da * Ji[2] - Ji[1] * db) / D, -30, 30), Math.max(-100, ini.temperatura - 60), Math.min(100, ini.temperatura + 60)); x.tinte = lim(x.tinte + lim((Jt[1] * db - da * Jt[2]) / D, -30, 30), Math.max(-100, ini.tinte - 45), Math.min(100, ini.tinte + 45)); } }
  }
  return { exposicion: +mejor.exposicion.toFixed(2), temperatura: Math.round(mejor.temperatura), tinte: Math.round(mejor.tinte), error: menos };
}

/** Curvas por canal y saturación para llevar los tonos de `img` a los de `ref`. */
export function copiarAire(img, ref, fuerza = 0.8) {
  const P = [0.01, 0.08, 0.25, 0.5, 0.75, 0.92, 0.99], curvas = {};
  ['r', 'g', 'b'].forEach((c, k) => {
    const x = cortes(img, k, P), y = cortes(ref, k, P), p = [];
    P.forEach((_, i) => { const u = x[i], v = u + (y[i] - u) * fuerza; if (p.length ? u - p.at(-1)[0] > 0.045 : u > 0.012) p.push([u, lim(v, p.at(-1)?.[1] ?? 0, 1)]); });
    // Las puntas siguen la misma tendencia, sin aplastar negros ni blancos.
    const a = p[0], z = p.at(-1); if (!a) return; const l = [[0, lim(a[1] - a[0] * 0.7, 0, 0.2)], ...p.filter(([u]) => u < 0.985), [1, lim(z[1] + (1 - z[0]) * 0.7, 0.75, 1)]];
    for (let i = 1; i < l.length; i++) { const paso = l[i][0] - l[i - 1][0]; l[i][1] = lim(l[i][1], l[i - 1][1] + paso * 0.25, l[i - 1][1] + paso * 3.2); }
    curvas[c] = l.map(([u, v]) => [+u.toFixed(4), +lim(v, 0, 1).toFixed(4)]);
  });
  const croma = (im) => { let s = 0, n = 0; for (let i = 0; i < im.data.length; i += 16) { const [L, a, b] = oklab(im.data[i], im.data[i + 1], im.data[i + 2]); if (L > 0.1 && L < 0.95) { s += Math.hypot(a, b); n++; } } return s / Math.max(1, n); };
  const k = croma(ref) / Math.max(0.004, croma(img)); return { curvas, saturacion: Math.round(lim((k - 1) * 55 * fuerza, -70, 35)) };
}

/** Temperatura y tinte que dejan gris lo que mide `leer({ temperatura, tinte })` -> [a, b] de OKLab. */
export function neutralizar(leer, ini = { temperatura: 0, tinte: 0 }, meta = [0, 0]) {
  let x = { ...ini }, mejor = { ...x }, menos = Infinity;
  for (let k = 0; k < 7; k++) {
    const m = leer(x), da = meta[0] - m[0], db = meta[1] - m[1], e = Math.hypot(da, db); if (e < menos) { menos = e; mejor = { ...x }; } if (e < 0.0015) break;
    const h = 6, t = leer({ ...x, temperatura: x.temperatura + (x.temperatura > 80 ? -h : h) }), i = leer({ ...x, tinte: x.tinte + (x.tinte > 80 ? -h : h) }), st = x.temperatura > 80 ? -h : h, si = x.tinte > 80 ? -h : h;
    const Jt = [(t[0] - m[0]) / st, (t[1] - m[1]) / st], Ji = [(i[0] - m[0]) / si, (i[1] - m[1]) / si], D = Jt[0] * Ji[1] - Ji[0] * Jt[1]; if (Math.abs(D) < 1e-10) break;
    x = { temperatura: lim(x.temperatura + lim((da * Ji[1] - Ji[0] * db) / D, -45, 45), -100, 100), tinte: lim(x.tinte + lim((Jt[0] * db - da * Jt[1]) / D, -45, 45), -100, 100) };
  }
  return { temperatura: Math.round(mejor.temperatura), tinte: Math.round(mejor.tinte), error: menos };
}
/**
 * Revelado automático: luz media, y puntas que llegan al blanco y al negro sin quemarse. `ver(cambios)` revela de verdad.
 * Mueve las cosas solo una parte: una foto nocturna sigue siendo de noche y una clara, clara. Un JPG ya viene revelado y se toca menos que un RAW (`cruda`).
 */
export function autoRevelar(ver, cruda = false) {
  const x = { exposicion: 0, contraste: 0, luces: 0, sombras: 0, blancos: 0, negros: 0 }, mira = (P) => cortes(ver(x), -1, P);
  const bisecar = (k, a, b, p, meta) => { for (let i = 0; i < 7; i++) { x[k] = (a + b) / 2; if (mira([p])[0] < meta) a = x[k]; else b = x[k]; } x[k] = Math.round(x[k]); };
  const [p5, p50, p95] = mira([0.05, 0.5, 0.95]), centro = 0.45 * p50 + 0.3 * p95 * 0.62 + 0.25 * (p5 + p95) / 2;
  const quiere = centro + (0.47 - centro) * (Math.abs(0.47 - centro) < 0.06 ? 0.2 : 0.45); let a = cruda ? -1 : -0.35, b = cruda ? 1.5 : 0.6;
  for (let i = 0; i < 8; i++) { x.exposicion = (a + b) / 2; const [q5, q50, q95] = mira([0.05, 0.5, 0.95]); if (0.45 * q50 + 0.3 * q95 * 0.62 + 0.25 * (q5 + q95) / 2 < quiere) a = x.exposicion; else b = x.exposicion; }
  x.exposicion = +(Math.round(x.exposicion / 0.05) * 0.05).toFixed(2);
  const [s, l] = mira([0.12, 0.93]); x.sombras = Math.round(lim((0.17 - s) * 260, 0, 40)); x.luces = Math.round(lim((0.84 - l) * 320, -55, 0));
  bisecar('blancos', -35, 30, 0.995, 0.955); bisecar('negros', -30, 25, 0.005, 0.03); if (x.negros < -20) x.negros = -20;
  // Ningún color debe perder detalle por aclarar: el cielo se quema antes en azul que en luz.
  const pierde = () => { const d = ver(x).data; let n = 0; for (let i = 0; i < d.length; i += 4) if (d[i] > 253 || d[i + 1] > 253 || d[i + 2] > 253) n++; return (n * 4) / d.length; };
  for (let i = 0; i < 8 && x.blancos > -30 && pierde() > 0.012; i++) x.blancos -= 8;
  for (let i = 0; i < 5 && x.luces > -60 && pierde() > 0.03; i++) x.luces -= 10;
  return x;
}
/** Puntos que deberían ser grises: los menos coloreados de la parte clara, sin contar lo quemado. */
export function grises(im) {
  const d = im.data, l = []; for (let i = 0; i < d.length; i += 4) { if (Math.max(d[i], d[i + 1], d[i + 2]) > 250) continue; const [L, a, b] = oklab(d[i], d[i + 1], d[i + 2]); if (L > 0.35) l.push([i, L, Math.hypot(a, b)]); }
  if (l.length * 4 < d.length * 0.03) return []; const corte = l.map((q) => q[1]).sort((a, b) => b - a)[Math.floor(l.length * 0.45)];
  return l.filter((q) => q[1] >= corte).sort((a, b) => a[2] - b[2]).slice(0, Math.max(12, Math.floor(l.length * 0.1))).map((q) => q[0]);
}
export const mediaDe = (im, l) => { let a = 0, b = 0; for (const i of l) { const q = oklab(im.data[i], im.data[i + 1], im.data[i + 2]); a += q[1]; b += q[2]; } return [a / l.length, b / l.length]; };
