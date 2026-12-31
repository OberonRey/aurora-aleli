import test from 'node:test';
import assert from 'node:assert/strict';
import { altoLibre, cajas, contar, enteras, moverCorte, nodo, repartir, repartos } from '../src/rejillas.js';
import { recorrido, tira, ventana } from '../src/lamina.js';

test('cada reparto tiene las fotos justas y llena la página sin solaparse', () => {
  for (let n = 1; n <= 12; n++) for (const a of repartos(n)) {
    assert.equal(contar(a), n); const c = cajas(a, [10, 20, 400, 500], 0).fotos; assert.equal(c.length, n); assert.ok(Math.abs(c.reduce((s, r) => s + r[2] * r[3], 0) - 200000) < 1e-3);
    for (const [x, y, w, h] of cajas(a, [10, 20, 400, 500], 6).fotos) assert.ok(x >= 10 && y >= 20 && x + w <= 410.001 && y + h <= 520.001 && w > 0 && h > 0);
  }
});
test('mover un corte conserva el total y respeta el mínimo', () => {
  const a = structuredClone(repartos(3)[0]), { cortes } = cajas(a, [0, 0, 100, 100], 0), k = cortes.find((c) => !c.ruta.length), p0 = [...nodo(a, k.ruta).p], s = p0[0] + p0[1];
  moverCorte(a, k, p0, 1e4); assert.ok(Math.abs(a.p[0] + a.p[1] - s) < 1e-9 && a.p[1] > 0); moverCorte(a, k, p0, 0); assert.deepEqual(a.p.map((v) => +v.toFixed(9)), p0.map((v) => +v.toFixed(9)));
});
test('las fotos enteras conservan su proporción y caben', () => {
  const r = [1.5, 0.67, 1.5, 1, 0.8, 1.78, 1.5], c = enteras(r, [5, 5, 300, 400], 4); assert.equal(c.length, r.length); c.forEach(([x, y, w, h], i) => { assert.ok(Math.abs(w / h - r[i]) < 1e-6); assert.ok(x >= 4.99 && y >= 4.99 && x + w <= 305.01 && y + h <= 405.01); });
  assert.deepEqual(repartir([1, 1, 1, 1], 2), [[1, 1], [1, 1]]); assert.ok(altoLibre(r, 300, 4, 100) > 100);
});
test('la ventana de una foto llena la caja y no se sale', () => { for (const z of [1, 2.5]) { const [x, y, w, h] = ventana({ width: 300, height: 200 }, 80, 100, { ox: 1, oy: 0, z }); assert.ok(Math.abs(w / h - 0.8) < 1e-9 && x + w <= 300.001 && y >= 0 && x >= 0); } });
test('un trazo recto se recorre a velocidad constante', () => { const r = recorrido([[0, 0], [0.25, 0], [0.5, 0], [1, 0]], 100, 50); assert.ok(Math.abs(r.largo - 100) < 1e-6 && Math.abs(r.en(40)[0] - 40) < 1e-6 && Math.abs(r.tangente(50, 5)) < 1e-9); });
test('la tira es continua: una foto partida sigue en la lámina siguiente', () => { const f = [1, 2, 3, 4, 5].map((id) => ({ id })), a = [0, 1, 2].map((i) => tira('pelicula', f, () => 1.5, 3, 100, 125, {}, i).sitios); for (const i of [0, 1]) for (const s of a[i]) { const o = a[i + 1].find((q) => q.f === s.f); if (o) assert.ok(Math.abs(s.r[0] - o.r[0] - 100) < 1e-6); } assert.deepEqual([...new Set(a.flat().map((s) => s.f.id))].sort(), [1, 2, 3, 4, 5]); });
