import test from 'node:test'; import assert from 'node:assert/strict';
import { N_TONO, deprimarios, tablaTono } from '../src/motor/tono.js';
import { aplicar, encuadre, ajustarRecorte, cabe } from '../src/motor/geometria.js';
import { AJUSTES } from '../src/motor/motor.js';

const en = (t, x, k) => t[Math.round(x * (N_TONO - 1)) * 4 + k];
test('los primarios no tiñen los grises', () => {
  for (const p of [null, [0, 0, 0, 0, 0, 0, 0], [60, -40, -100, 100, 30, 80, 20]]) { const M = deprimarios(p); for (let f = 0; f < 3; f++) assert.ok(Math.abs(M[f * 3] + M[f * 3 + 1] + M[f * 3 + 2] - 1) < 1e-9); }
  assert.deepEqual(deprimarios([0, 0, 0, 0, 0, 0, 50]), [1, 0, 0, 0, 1, 0, 0, 0, 1]);
});
test('la curva de luz no toca los canales', () => {
  const t = tablaTono({ curvas: { l: [[0, 0], [0.5, 0.7], [1, 1]] } });
  for (const x of [0, 0.25, 0.5, 1]) { assert.ok(Math.abs(en(t, x, 0) - x) < 1e-3); } assert.ok(Math.abs(en(t, 0.5, 3) - 0.7) < 1e-2);
});
test('sin curva de luz, la cuarta columna es la identidad', () => { const t = tablaTono({ curvas: { r: [[0, 0.1], [1, 1]] } }); for (const x of [0, 0.3, 1]) assert.ok(Math.abs(en(t, x, 3) - x) < 1e-3); });
test('el equilibrio de las ruedas lleva el tinte hacia las luces o las sombras', () => {
  const medio = (b) => { const t = tablaTono({ ruedas: { s: [0, 0, 0], m: [0, 0, 0], a: [0.5, 0, 0], b: [b, 0, 0] } }); return en(t, 0.4, 0) - en(t, 0.4, 2); };
  assert.ok(medio(0.8) > medio(0) && medio(0) > medio(-0.8) && medio(-0.8) > 0);
});
test('el aspecto estira a lo ancho o a lo alto sin mover el centro', () => {
  const e = encuadre({ ...AJUSTES, aspecto: 50 }, 600, 400), q = aplicar(e.M, 300, 200); assert.ok(Math.hypot(q[0] - 300, q[1] - 200) < 1e-6);
  const [x] = aplicar(e.M, 600, 200), [, y] = aplicar(e.M, 300, 400); assert.ok(x < 600 && y > 400);
  assert.ok(cabe(ajustarRecorte({ ...AJUSTES, aspecto: -80 }, 600, 400), 600, 400));
});
import { conRegla, enderezar } from '../src/enderezar.js';
import { neutralizar } from '../src/igualar.js';
/** Dibuja una escena de líneas rectas vista a través de un encuadre conocido. */
function escena(a, w = 360, h = 240, v = true) {
  const { M } = encuadre({ ...AJUSTES, ...a }, w, h), D = M[0] * (M[4] * M[8] - M[5] * M[7]) - M[1] * (M[3] * M[8] - M[5] * M[6]) + M[2] * (M[3] * M[7] - M[4] * M[6]);
  const I = [M[4] * M[8] - M[5] * M[7], M[2] * M[7] - M[1] * M[8], M[1] * M[5] - M[2] * M[4], M[5] * M[6] - M[3] * M[8], M[0] * M[8] - M[2] * M[6], M[2] * M[3] - M[0] * M[5], M[3] * M[7] - M[4] * M[6], M[1] * M[6] - M[0] * M[7], M[0] * M[4] - M[1] * M[3]].map((q) => q / D), data = new Uint8ClampedArray(w * h * 4); let s = 3;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { let t = 0; for (const [i, j] of [[0.25, 0.25], [0.75, 0.25], [0.25, 0.75], [0.75, 0.75]]) { const [p, q] = aplicar(I, x + i, y + j), en = (z, n) => ((Math.floor(z / n) % 2) + 2) % 2; t += (v ? en(p, 53) * 70 : 0) + en(q, 61) * 60; } s = (s * 16807) % 2147483647; const g = 50 + t / 4 + (s % 9); data.set([g, g, g, 255], (y * w + x) * 4); }
  return { data, width: w, height: h };
}
test('encuentra el horizonte torcido', () => { for (const g of [-6.3, 2.4, 0]) { const r = enderezar(escena({ angulo: g }), 'horizonte'); assert.ok(r && Math.abs(r.angulo - g) < 0.3, `${g} -> ${JSON.stringify(r)}`); } });
test('encuentra la caída de las verticales', () => { const r = enderezar(escena({ perspV: 35, angulo: 2 }), 'verticales'); assert.ok(r && Math.abs(r.perspV - 35) < 5 && Math.abs(r.angulo - 2) < 0.6, JSON.stringify(r)); });
test('no endereza donde no hay líneas', () => { const w = 300, h = 200, data = new Uint8ClampedArray(w * h * 4); let s = 9; for (let i = 0; i < w * h; i++) { s = (s * 16807) % 2147483647; data.set([90 + (s % 80), 90 + (s % 80), 90 + (s % 80), 255], i * 4); } assert.equal(enderezar({ data, width: w, height: h }, 'horizonte'), null); assert.equal(enderezar(escena({}, 300, 200, false), 'verticales'), null); });
test('la regla lleva la línea al eje más cercano', () => { assert.equal(conRegla(0, 100, 5.24), -3); assert.equal(conRegla(1, 5.24, 100), 4); });
test('el cuentagotas deja gris el punto elegido', () => { const leer = ({ temperatura: t, tinte: i }) => [0.02 + i * 0.0006 + t * 0.0001, -0.03 + t * 0.0008 - i * 0.0002], r = neutralizar(leer); assert.ok(Math.hypot(...leer(r)) < 0.002); });
