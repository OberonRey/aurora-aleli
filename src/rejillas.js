// Repartos de fotos en una página. Un reparto es un árbol: 0 es una foto; { d, p, k } divide en fila («h») o columna («v»).
const parte = (d) => (...k) => ({ d, p: k.map((x) => (Array.isArray(x) ? x[0] : 1)), k: k.map((x) => (Array.isArray(x) ? x[1] : x)) });
export const fila = parte('h'), col = parte('v');
export const contar = (a) => (a ? a.k.reduce((s, q) => s + contar(q), 0) : 1);
const varias = (n, d) => (n === 1 ? 0 : d(...Array(n).fill(0)));
/** Rejilla de `n` fotos en filas de tamaño parecido; las filas cortas van primero. */
function filas(n, porFila) { const r = Math.ceil(n / porFila), base = Math.floor(n / r), extra = n - base * r, l = Array.from({ length: r }, (_, i) => base + (i >= r - extra ? 1 : 0)); return r === 1 ? varias(n, fila) : col(...l.map((k) => varias(k, fila))); }
const girar = (a) => (a ? { d: a.d === 'h' ? 'v' : 'h', p: [...a.p], k: a.k.map(girar) } : 0);

/** Repartos que se ofrecen para `n` fotos, sin repetidos. */
export function repartos(n) {
  if (n <= 1) return [0];
  const l = [], grande = (peso, resto, d) => d([peso, 0], [1, resto]);
  if (n === 2) l.push(col(0, 0), fila(0, 0), col([1.7, 0], 0), fila([1.7, 0], 0));
  else {
    l.push(grande(1.6, varias(n - 1, fila), col), grande(1.6, varias(n - 1, col), fila));
    for (let c = 2; c <= Math.min(5, Math.ceil(n / 2)); c++) l.push(filas(n, c));
    l.push(filas(n, Math.ceil(Math.sqrt(n))), girar(filas(n, Math.ceil(Math.sqrt(n)))));
    if (n === 3) l.push(col(0, 0, 0), fila(0, 0, 0), fila([1, col(0, 0)], [1.6, 0]));
    if (n >= 4) { const m = Math.floor((n - 1) / 2); l.push(col([1, varias(m, fila)], [1.7, 0], [1, varias(n - 1 - m, fila)]), fila([1, varias(m, col)], [1.7, 0], [1, varias(n - 1 - m, col)])); }
    if (n >= 5) l.push(col([1.5, fila([1.5, 0], [1, 0])], [1, varias(n - 2, fila)]));
  }
  const vistos = new Set(); return l.filter((a) => { const s = JSON.stringify(a); return !vistos.has(s) && vistos.add(s); });
}
/** Cajas de cada foto y cortes que se pueden arrastrar. */
export function cajas(a, [x, y, w, h], hueco = 0, ruta = []) {
  if (!a) return { fotos: [[x, y, w, h]], cortes: [] };
  const h0 = a.d === 'h', total = (h0 ? w : h) - hueco * (a.k.length - 1), suma = a.p.reduce((s, v) => s + v, 0), sale = { fotos: [], cortes: [] }; let p = h0 ? x : y;
  a.k.forEach((q, i) => {
    const l = (total * a.p[i]) / suma, r = cajas(q, h0 ? [p, y, l, h] : [x, p, w, l], hueco, [...ruta, i]); sale.fotos.push(...r.fotos); sale.cortes.push(...r.cortes); p += l;
    if (i < a.k.length - 1) { sale.cortes.push({ ruta, i, d: a.d, r: h0 ? [p, y, hueco, h] : [x, p, w, hueco], total, suma }); p += hueco; }
  });
  return sale;
}
/** Mueve un corte `px` puntos. Ninguna parte baja del 8 %. */
export function moverCorte(a, corte, p0, px) {
  let n = a; for (const i of corte.ruta) n = n.k[i]; const d = (px / corte.total) * corte.suma, min = corte.suma * 0.08, s = p0[corte.i] + p0[corte.i + 1], v = Math.min(s - min, Math.max(min, p0[corte.i] + d)); n.p[corte.i] = v; n.p[corte.i + 1] = s - v;
}
export const nodo = (a, ruta) => ruta.reduce((n, i) => n.k[i], a);

/** Fotos enteras, sin recortar: filas de la misma anchura que llenan la página lo mejor posible. `r` son proporciones. */
export function enteras(r, [X, Y, W, H], hueco = 0) {
  if (!r.length) return []; let mejor = null;
  for (let n = 1; n <= r.length; n++) {
    const l = repartir(r, n), hs = l.map((q) => (W - hueco * (q.length - 1)) / q.reduce((s, v) => s + v, 0)); if (hs.some((v) => v <= 0)) continue;
    const total = hs.reduce((s, v) => s + v, 0) + hueco * (n - 1), k = Math.min(1, H / total), area = total * k * k * W; if (!mejor || area > mejor.area) mejor = { l, hs, total, k, area };
  }
  if (!mejor) return []; const { l, hs, total, k } = mejor, x0 = X + (W - W * k) / 2, sale = []; let y = Y + (H - total * k) / 2;
  l.forEach((q, i) => { let x = x0; for (const v of q) { sale.push([x, y, v * hs[i] * k, hs[i] * k]); x += (v * hs[i] + hueco) * k; } y += (hs[i] + hueco) * k; }); return sale;
}
/** Alto que necesitan las fotos enteras para llenar el ancho con filas de una altura parecida a `alto`. */
export function altoLibre(r, W, hueco, alto) { const n = Math.min(r.length, Math.max(1, Math.round((r.reduce((s, v) => s + v, 0) * alto) / W))); return repartir(r, n).reduce((s, q) => s + (W - hueco * (q.length - 1)) / q.reduce((t, v) => t + v, 0), hueco * (n - 1)); }
/** Parte la lista en `n` grupos seguidos de suma parecida. */
export function repartir(v, n) {
  const N = v.length, ac = [0]; for (const x of v) ac.push(ac.at(-1) + x); const C = Array.from({ length: n + 1 }, () => Array(N + 1).fill(Infinity)), D = Array.from({ length: n + 1 }, () => Array(N + 1).fill(0)), media = ac[N] / n; C[0][0] = 0;
  for (let i = 1; i <= n; i++) for (let j = i; j <= N; j++) for (let k = i - 1; k < j; k++) { const e = C[i - 1][k] + (ac[j] - ac[k] - media) ** 2; if (e < C[i][j]) { C[i][j] = e; D[i][j] = k; } }
  const l = []; for (let i = n, j = N; i > 0; i--) { l.unshift(v.slice(D[i][j], j)); j = D[i][j]; } return l;
}
