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
/** Caja [x, y, ancho, alto], de 0 a 1 y con margen, de lo que es sujeto. null si no hay o si ya llena la foto. */
export function cajaDe({ w, h, d }, lleno = 0.6) {
  const c = new Uint32Array(w), f = new Uint32Array(h); let n = 0;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (d[y * w + x] > 0.5) { c[x]++; f[y]++; n++; }
  if (n < w * h * 0.0004) return null;
  const lim = (v, k) => { let s = 0, a = 0; while (a < v.length && (s += v[a]) <= n * k) a++; let b = v.length - 1; s = 0; while (b > a && (s += v[b]) <= n * k) b--; return [a / v.length, (b + 1) / v.length]; };
  const [x0, x1] = lim(c, 0.001), [y0, y1] = lim(f, 0.001); if (Math.max(x1 - x0, y1 - y0) > lleno) return null;
  const mx = Math.max(0.03, (x1 - x0) * 0.25), my = Math.max(0.03, (y1 - y0) * 0.25), X = Math.max(0, x0 - mx), Y = Math.max(0, y0 - my);
  return [X, Y, Math.min(1, x1 + mx) - X, Math.min(1, y1 + my) - Y];
}
/**
 * Pone en un mapa W × H la segunda mirada, hecha de cerca en la caja. Solo perfila lo que ya vio la primera:
 * no añade nada lejos de ella y, si no se parecen, se descarta.
 */
export function juntarCerca(lejos, cerca, [cx, cy, cw, ch], W, H) {
  const s = escalar(lejos, W, H), cerca1 = caja(s, W, H, Math.max(1, Math.round(Math.max(W, H) * 0.003))), x0 = Math.round(cx * W), y0 = Math.round(cy * H), w = Math.min(W - x0, Math.round(cw * W)), h = Math.min(H - y0, Math.round(ch * H));
  const e = Math.max(1, Math.round(cerca.w / w / 2)), g = escalar(cerca, w * e, h * e); let y = 0, o = 0; const q = new Float32Array(w * h);
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    let v = 0; for (let b = 0; b < e; b++) for (let a = 0; a < e; a++) v += g[(j * e + b) * w * e + i * e + a]; v /= e * e;
    const k = (y0 + j) * W + x0 + i, p = s[k]; v *= Math.min(1, cerca1[k] * 3); q[j * w + i] = v; y += Math.min(v, p); o += Math.max(v, p);
  }
  if (o && y / o > 0.72) for (let j = 0; j < h; j++) s.set(q.subarray(j * w, j * w + w), (y0 + j) * W + x0);
  return { w: W, h: H, d: s };
}
/** Cuadros, de 0 a 1, que cubren el contorno de la figura: la IA los mira uno a uno, ampliados. Vacío si no hay figura. */
export function cuadrosDe({ w, h, d }, lado = 0.46, tope = 4) {
  const L = Math.max(w, h), t = Math.min(Math.round(L * lado), w, h); let x0 = w, x1 = 0, y0 = h, y1 = 0;
  const borde = new Uint8Array(w * h);
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) { const i = y * w + x, v = d[i] > 0.5; if (v !== d[i + 1] > 0.5 || v !== d[i + w] > 0.5) { borde[i] = 1; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); } }
  if (x1 < x0) return [];
  const reparte = (a, b, max) => { const m = t * 0.12, u = Math.max(0, a - m), v = Math.min(max, b + m), n = Math.max(1, Math.ceil((v - u - t * 0.22) / (t * 0.78))); return Array.from({ length: n }, (_, k) => Math.round(Math.min(max - t, Math.max(0, n === 1 ? (u + v - t) / 2 : u + ((v - u - t) * k) / (n - 1))))); };
  const l = [];
  for (const y of reparte(y0, y1, h)) for (const x of reparte(x0, x1, w)) { let n = 0; for (let j = y; j < y + t; j++) for (let i = x; i < x + t; i++) n += borde[j * w + i]; if (n > t * 0.15) l.push({ n, y, c: [x / w, y / h, t / w, t / h] }); }
  return l.sort((a, b) => b.n - a.n).slice(0, tope).map((q) => q.c);      // si son muchos, los que más contorno tienen
}
/**
 * Contorno fino, de W × H, a partir de la figura entera y de los cuadros mirados de cerca ([{ c, m }]).
 * Solo cambia una franja alrededor del borde; un cuadro que no reconoce a la figura se descarta. `y` es la luz de la foto.
 */
export function afinarContorno(lejos, cuadros, y, W, H) {
  const s = escalar(lejos, W, H), L = Math.max(W, H), z = caja(s.map((v) => (v > 0.5 ? 1 : 0)), W, H, Math.max(2, Math.round(L * 0.011))), suma = new Float32Array(W * H), peso = new Float32Array(W * H);
  for (const { c: [cx, cy, cw, ch], m } of cuadros) {
    const x0 = Math.round(cx * W), y0 = Math.round(cy * H), w = Math.min(W - x0, Math.round(cw * W)), h = Math.min(H - y0, Math.round(ch * H)), q = escalar(m, w, h); let n = 0, a = 0;
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) if (z[(y0 + j) * W + x0 + i] > 0.99) { n++; a += q[j * w + i]; }
    if (n > w * h * 0.004 && a / n < 0.8) continue;
    const f = Math.round(w * 0.12), cerca = (v, max, ini, tot) => Math.min(1, ini <= 1 ? 1 : (v + 1) / f, ini + max >= tot - 1 ? 1 : (max - v) / f);      // en el borde de la foto no hay vecino con quien fundirse
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const k = (y0 + j) * W + x0 + i, p = cerca(i, w, x0, W) * cerca(j, h, y0, H); suma[k] += q[j * w + i] * p; peso[k] += p; }
  }
  const r = new Float32Array(W * H);
  for (let k = 0; k < r.length; k++) { const en = Math.min(1, 8 * Math.min(z[k], 1 - z[k])) * Math.min(1, peso[k]); r[k] = en > 0 ? s[k] + ((peso[k] ? suma[k] / peso[k] : s[k]) - s[k]) * en : s[k]; }
  if (!y) return r;
  // Ciñe el borde a la luz de la foto: los pelos sueltos entran y el fondo que se colaba sale.
  // Donde la figura y el fondo tienen la misma luz, la foto no dice dónde está el borde: ahí manda la IA.
  const g = guiar(r, y, W, H, 3, 0.0005), R = Math.max(3, Math.round(L * 0.005)), n1 = caja(r, W, H, R), y1 = caja(r.map((v, i) => v * y[i]), W, H, R), yt = caja(y, W, H, R);
  const claro = (k) => { const d = Math.abs(y1[k] / Math.max(n1[k], 0.02) - (yt[k] - y1[k]) / Math.max(1 - n1[k], 0.02)), t = Math.min(1, Math.max(0, (d - 0.07) / 0.13)); return t * t * (3 - 2 * t); };
  for (let k = 0; k < r.length; k++) if (z[k] > 0 && z[k] < 1) { const v = Math.min(1, Math.max(0, (g[k] - 0.10) / 0.82)); r[k] += (v - r[k]) * Math.min(1, 8 * Math.min(z[k], 1 - z[k])) * claro(k); }
  return r;
}
/**
 * Cielo: lo lejano, liso y unido al borde de arriba. `y` es la luz (0 a 1); `d`, la cercanía si se conoce.
 * En el cielo la cercanía vale justo cero; una fachada, por lejos que esté, queda algo por encima.
 * Las ramas finas las resuelve después el filtro guiado. null si no hay cielo.
 */
export function cieloDe({ w, h, rgba, y, d, arriba = 0 }) {
  const n = w * h, r = Math.max(1, Math.round(Math.max(w, h) * 0.003)), m = caja(y, w, h, r), q = caja(y.map((v) => v * v), w, h, r), pasa = new Uint8Array(n);
  for (let i = 0; i < n; i++) {
    const R = rgba[i * 4] / 255, G = rgba[i * 4 + 1] / 255, B = rgba[i * 4 + 2] / 255, liso = Math.sqrt(Math.max(0, q[i] - m[i] * m[i])) < 0.045, verde = d ? G > B * 1.25 && G > R * 1.12 : G > B * 1.06 && G > R * 1.02;
    // Azul, o claro y poco teñido. Con la distancia basta con que no sea verde: así entran los atardeceres.
    pasa[i] = liso && !verde && (d ? d[i] < 0.01 : B > R * 1.05 ? y[i] > 0.18 : y[i] > 0.62 && Math.max(R, G, B) - Math.min(R, G, B) < 0.16) ? 1 : 0;
  }
  // Empieza en el borde que queda arriba al mirar la foto y avanza por lo que pasa el examen sin saltos de luz.
  const cola = new Int32Array(n), dentro = new Uint8Array(n); let fin = 0;
  const mete = (i) => { if (pasa[i] && !dentro[i]) { dentro[i] = 1; cola[fin++] = i; } };
  if (arriba % 2 === 0) for (let x = 0; x < w; x++) mete(arriba ? (h - 1) * w + x : x); else for (let k = 0; k < h; k++) mete(arriba === 1 ? k * w : k * w + w - 1);
  for (let k = 0; k < fin; k++) { const i = cola[k], x = i % w; for (const j of [x ? i - 1 : -1, x < w - 1 ? i + 1 : -1, i - w, i + w]) if (j >= 0 && j < n && Math.abs(m[j] - m[i]) < 0.035) mete(j); }
  if (fin < n * 0.012) return null;
  const f = Float32Array.from(dentro);
  // Las nubes con mucho borde y los huecos junto a una roca también son cielo: están lejos, los rodea y no son más oscuros que él.
  if (d) for (let k = 0, R = Math.max(3, Math.round(Math.max(w, h) * 0.018)); k < 4; k++) {
    const p = caja(f, w, h, R), l = caja(f.map((v, i) => v * y[i]), w, h, R); let n1 = 0;
    for (let i = 0; i < n; i++) if (!f[i] && d[i] < 0.035 && p[i] > 0.34 && y[i] > l[i] / p[i] - 0.10 && !(rgba[i * 4 + 1] > rgba[i * 4 + 2] * 1.25 && rgba[i * 4 + 1] > rgba[i * 4] * 1.12)) { f[i] = 1; n1++; }
    if (!n1) break;
  }
  const g = guiar(caja(f, w, h, 1), y, w, h, Math.max(4, Math.round(Math.max(w, h) * 0.010)), 0.0006);
  return g.map((v) => Math.min(1, Math.max(0, (v - 0.22) / 0.56)));
}
/** Mapas al tamaño de la foto reducida y pegados a sus bordes. */
export function ajustar({ w, h, rgba, distancia, sujeto, objeto, cielo, arriba, cuadros }) {
  const y = new Float32Array(w * h); for (let i = 0; i < y.length; i++) y[i] = (0.299 * rgba[i * 4] + 0.587 * rgba[i * 4 + 1] + 0.114 * rgba[i * 4 + 2]) / 255;
  if (cuadros) return { m: afinarContorno(sujeto, cuadros, y, w, h) };
  if (objeto) return { m: guiar(escalar(objeto, w, h), y, w, h, 3, 0.0008).map((v) => Math.min(1, Math.max(0, (v - 0.12) / 0.76))) };
  if (cielo) return { m: cieloDe({ w, h, rgba, y, d: distancia ? escalar(distancia, w, h) : null, arriba }) };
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
