import test from 'node:test';
import assert from 'node:assert/strict';
import { acercar, analizarNiveles, comun, copiarAire, medir, oklab } from '../src/igualar.js';
import { nivel, tablaTono } from '../src/motor/tono.js';
import { leerCube } from '../src/cube.js';

const img = (f, w = 64, h = 48) => { const data = new Uint8ClampedArray(w * h * 4); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const c = f(x / (w - 1), y / (h - 1)); data.set([...c.map((v) => v * 255), 255], (y * w + x) * 4); } return { width: w, height: h, data }; };
test('OKLab: el gris no tiene color y la luz crece', () => {
  const [L, a, b] = oklab(128, 128, 128); assert.ok(Math.abs(a) < 1e-3 && Math.abs(b) < 1e-3); assert.ok(L > oklab(60, 60, 60)[0]); assert.ok(Math.abs(oklab(255, 255, 255)[0] - 1) < 1e-3);
});
test('igualar encuentra la exposición y el color que faltan', () => {
  const rev = (a) => medir(img((x, y) => { const e = 2 ** a.exposicion, t = a.temperatura / 400, g = a.tinte / 400, v = (0.10 + 0.25 * x + 0.1 * y) * e; return [v * (1 + t), v * (1 - g), v * (1 - t)].map((q) => Math.min(1, q) ** 0.45); }));
  const r = acercar({ exposicion: 0, temperatura: 0, tinte: 0 }, rev({ exposicion: 0.8, temperatura: 30, tinte: -20 }), rev);
  assert.ok(Math.abs(r.exposicion - 0.8) < 0.08, `exposición ${r.exposicion}`); assert.ok(Math.abs(r.temperatura - 30) < 5, `temperatura ${r.temperatura}`); assert.ok(Math.abs(r.tinte + 20) < 5, `tinte ${r.tinte}`);
});
test('el punto común no se deja llevar por una foto rara', () => {
  const m = [0.5, 0.52, 0.51, 0.95].map((L) => ({ L, a: 0, b: 0, cara: null })); assert.ok(comun(m).L < 0.55);
});
test('niveles automáticos estiran una foto apagada', () => {
  const q = analizarNiveles(img((x) => [0.2 + 0.5 * x, 0.2 + 0.5 * x, 0.2 + 0.5 * x])).m; assert.ok(q[0] > 0.18 && q[2] < 0.73);
});
test('niveles: negro, blanco y salida', () => {
  const f = nivel([0.2, 1, 0.8, 0.1, 0.9]); assert.ok(Math.abs(f(0.2) - 0.1) < 1e-9 && Math.abs(f(0.8) - 0.9) < 1e-9 && Math.abs(f(0.5) - 0.5) < 1e-9);
  const t = tablaTono({ niveles: { r: [0, 1, 0.5, 0, 1] } }); assert.ok(t[600 * 4] > 0.99 && Math.abs(t[600 * 4 + 1] - 600 / 1023) < 2e-3);
});
test('copiar el aire devuelve curvas crecientes que acercan los tonos', () => {
  const a = img((x, y) => [x, x, y]), b = img((x, y) => [x * 0.6 + 0.3, x * 0.6 + 0.2, y * 0.5 + 0.1]), { curvas, saturacion } = copiarAire(a, b, 1);
  for (const c of Object.values(curvas)) for (let i = 1; i < c.length; i++) assert.ok(c[i][0] > c[i - 1][0] && c[i][1] >= c[i - 1][1]);
  const m = curvas.r.reduce((p, q) => (Math.abs(q[0] - 0.5) < Math.abs(p[0] - 0.5) ? q : p)); assert.ok(Math.abs(m[1] - (m[0] * 0.6 + 0.3)) < 0.05); assert.ok(Number.isInteger(saturacion));
});
test('.cube: lee 3D y 1D, y rechaza lo incompleto', () => {
  const l = ['LUT_3D_SIZE 2']; for (let b = 0; b < 2; b++) for (let g = 0; g < 2; g++) for (let r = 0; r < 2; r++) l.push(`${r} ${g} ${b}`);
  const q = leerCube(l.join('\n')); assert.equal(q.n, 2); assert.deepEqual([...q.d.slice(3, 6)], [65535, 0, 0]);
  const u = leerCube('LUT_1D_SIZE 2\n0 0 0\n1 0.5 1'); assert.equal(u.n, 33); assert.equal(u.d.at(-2), 32768); assert.throws(() => leerCube('LUT_3D_SIZE 4\n0 0 0'));
});
