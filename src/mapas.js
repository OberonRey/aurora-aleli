// Cuentas sobre mapas de un canal: distancia y sujeto. También se ejecuta en un hilo aparte.
export const mediana = (v) => (v.length ? [...v].sort((a, b) => a - b)[v.length >> 1] : 0);
export const caja = (v, w, h, r) => {        // media móvil separable
  const t = new Float32Array(w * h), s = new Float32Array(w * h);
  for (let y = 0; y < h; y++) { let q = 0; for (let x = -r; x <= r; x++) q += v[y * w + Math.min(w - 1, Math.max(0, x))]; for (let x = 0; x < w; x++) { t[y * w + x] = q / (2 * r + 1); q += v[y * w + Math.min(w - 1, x + r + 1)] - v[y * w + Math.max(0, x - r)]; } }
  for (let x = 0; x < w; x++) { let q = 0; for (let y = -r; y <= r; y++) q += t[Math.min(h - 1, Math.max(0, y)) * w + x]; for (let y = 0; y < h; y++) { s[y * w + x] = q / (2 * r + 1); q += t[Math.min(h - 1, y + r + 1) * w + x] - t[Math.max(0, y - r) * w + x]; } }
  return s;
};
/** Filtro guiado: ajusta una máscara blanda a los bordes de la imagen. */
export function guiar(m, g, w, h, r, eps) {
  const por = (a, b) => a.map((v, i) => v * b[i]), mg = caja(g, w, h, r), mm = caja(m, w, h, r), gg = caja(por(g, g), w, h, r), gm = caja(por(g, m), w, h, r);
  const a = gm.map((v, i) => (v - mg[i] * mm[i]) / (gg[i] - mg[i] ** 2 + eps)), b = mm.map((v, i) => v - a[i] * mg[i]), A = caja(a, w, h, r), B = caja(b, w, h, r);
  return g.map((v, i) => Math.min(1, Math.max(0, A[i] * v + B[i])));
}
/**
 * Junta la distancia y el sujeto: en el borde de la figura, cada lado toma la distancia de su propio plano,
 * así el pelo y los dedos quedan bien separados del fondo.
 */
export function afinarDistancia(d, m, w, h) {
  const r = Math.max(2, Math.round(Math.max(w, h) * 0.012)), F = new Float32Array(w * h), B = new Float32Array(w * h), f = new Float32Array(w * h), b = new Float32Array(w * h);
  for (let i = 0; i < d.length; i++) { f[i] = m[i] > 0.92 ? 1 : 0; b[i] = m[i] < 0.08 ? 1 : 0; F[i] = d[i] * f[i]; B[i] = d[i] * b[i]; }
  const [cF, cf, cB, cb] = [F, f, B, b].map((v) => caja(v, w, h, r)), s = new Float32Array(w * h);
  for (let i = 0; i < d.length; i++) {
    if (cf[i] < 0.02 || cb[i] < 0.02) { s[i] = d[i]; continue; }           // lejos de cualquier borde
    const df = cF[i] / cf[i], db = cB[i] / cb[i], k = Math.min(1, 6 * Math.min(cf[i], cb[i])) * Math.min(1, Math.max(0, (df - db) * 12));
    s[i] = d[i] + (db + (df - db) * m[i] - d[i]) * k;
  }
  return s;
}
/** Cercanía que conviene enfocar: la mediana de la figura o, si no hay, la del centro. */
export function focoDe(d, m, w, h) {
  const v = [];
  if (m) for (let y = 0; y < h * 0.62; y += 3) for (let x = 0; x < w; x += 3) if (m[y * w + x] > 0.8) v.push(d[y * w + x]);
  if (v.length < 60) { v.length = 0; for (let y = Math.floor(h * 0.35); y < h * 0.65; y += 3) for (let x = Math.floor(w * 0.35); x < w * 0.65; x += 3) v.push(d[y * w + x]); }
  return mediana(v);
}

/** Cambia de tamaño un mapa de un canal con interpolación suave. */
export function escalar({ w, h, d }, W, H) {
  const s = new Float32Array(W * H);
  for (let y = 0; y < H; y++) {
    const v = Math.min(h - 1, Math.max(0, ((y + 0.5) * h) / H - 0.5)), y0 = Math.floor(v), y1 = Math.min(h - 1, y0 + 1), fy = v - y0;
    for (let x = 0; x < W; x++) {
      const u = Math.min(w - 1, Math.max(0, ((x + 0.5) * w) / W - 0.5)), x0 = Math.floor(u), x1 = Math.min(w - 1, x0 + 1), fx = u - x0;
      s[y * W + x] = (d[y0 * w + x0] * (1 - fx) + d[y0 * w + x1] * fx) * (1 - fy) + (d[y1 * w + x0] * (1 - fx) + d[y1 * w + x1] * fx) * fy;
    }
  }
  return s;
}
/** Mapas al tamaño de la foto reducida y pegados a sus bordes. */
export function ajustar({ w, h, rgba, distancia, sujeto, objeto }) {
  const y = new Float32Array(w * h); for (let i = 0; i < y.length; i++) y[i] = (0.299 * rgba[i * 4] + 0.587 * rgba[i * 4 + 1] + 0.114 * rgba[i * 4 + 2]) / 255;
  if (objeto) return { m: guiar(escalar(objeto, w, h), y, w, h, 3, 0.0008).map((v) => Math.min(1, Math.max(0, (v - 0.12) / 0.76))) };
  const m = sujeto ? escalar(sujeto, w, h) : null; let d = distancia ? escalar(distancia, w, h) : null;
  if (d) { d = guiar(d, y, w, h, 6, 0.0009); if (m) d = afinarDistancia(d, m, w, h); }
  return { d, m, foco: d ? focoDe(d, m, w, h) : null };
}
const enHilo = typeof WorkerGlobalScope !== 'undefined' && globalThis instanceof WorkerGlobalScope;
if (enHilo) globalThis.onmessage = (e) => { const r = ajustar(e.data.q); postMessage({ n: e.data.n, r }, [r.d?.buffer, r.m?.buffer].filter(Boolean)); };
let hilo, turno = 0; const esperas = new Map();
export function enFondo(q) {
  if (!hilo) { hilo = new Worker(new URL('./mapas.js', import.meta.url), { type: 'module' }); hilo.onmessage = (e) => { esperas.get(e.data.n)[0](e.data.r); esperas.delete(e.data.n); }; hilo.onerror = (e) => { for (const [, no] of esperas.values()) no(new Error(e.message ?? 'Fallo al ajustar los mapas.')); esperas.clear(); hilo = null; }; }
  return new Promise((si, no) => { const n = ++turno; esperas.set(n, [si, no]); hilo.postMessage({ n, q }); });
}
