import test from 'node:test'; import assert from 'node:assert/strict';
import { AMBIENTES, MODOS_LUZ, alOtroLado, colocar, vieneDeLaDerecha } from '../src/luces.js';
test('los ambientes de luz están completos y sin repetir', () => {
  assert.equal(new Set(MODOS_LUZ.map((m) => m.nombre)).size, MODOS_LUZ.length); assert.ok(AMBIENTES.every(([g, l]) => g && l.length));
  for (const { nombre, nota, r } of MODOS_LUZ) {
    assert.ok(nota.length > 10, nombre); assert.ok(r.luces.length <= 4, nombre);
    for (const c of [r.cuarto.c, r.fondo.c, r.am?.s, r.am?.l, ...r.luces.map((l) => l.c)]) if (c !== undefined) assert.match(c, /^#[0-9a-f]{6}$/, nombre);
    for (const l of r.luces) for (const k of ['z', 't', 'f', 's', 'v']) assert.ok((l[k] ?? 0) >= 0 && (l[k] ?? 0) <= 100, `${nombre} ${k}`);
  }
});
test('las luces siguen a la cara y no tocan el ambiente original', () => {
  const m = MODOS_LUZ.find((q) => q.nombre === 'Farola').r, antes = JSON.stringify(m), q = colocar(m, { centro: [0.7, 0.5] });
  assert.ok(q.luces[0].x > m.luces[0].x && q.luces[0].y > m.luces[0].y); assert.equal(JSON.stringify(m), antes);
  const d = colocar(m, { centro: [0.5, 0.3], derecha: true }); assert.ok(Math.abs(d.luces[0].x - (1 - m.luces[0].x)) < 1e-9);
  assert.deepEqual(alOtroLado(alOtroLado(q)), q);
});
test('reconoce el lado del que venía la luz', () => {
  const im = (f) => { const d = new Uint8ClampedArray(40 * 20 * 4); for (let i = 0; i < 800; i++) d.fill(f((i % 40) / 39), i * 4, i * 4 + 3); return { width: 40, height: 20, data: d }; };
  assert.equal(vieneDeLaDerecha(im((u) => 60 + u * 120)), true); assert.equal(vieneDeLaDerecha(im((u) => 180 - u * 120)), false); assert.equal(vieneDeLaDerecha(im(() => 120)), false);
});
