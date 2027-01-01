import test from 'node:test';
import assert from 'node:assert/strict';
import { cajaDe, juntarCerca } from '../src/mapas.js';

const mapa = (w, h, f) => { const d = new Float32Array(w * h); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) d[y * w + x] = f((x + 0.5) / w, (y + 0.5) / h) ? 1 : 0; return { w, h, d }; };
const en = (x, y, a, b, c, d) => x > a && x < c && y > b && y < d;

test('la caja rodea al sujeto pequeño con margen, y no hay caja si ya llena la foto', () => {
  const [x, y, w, h] = cajaDe(mapa(200, 200, (u, v) => en(u, v, 0.4, 0.5, 0.5, 0.8)));
  assert.ok(x < 0.4 && y < 0.5 && x + w > 0.5 && y + h > 0.8 && w < 0.2 && h < 0.5);
  assert.equal(cajaDe(mapa(200, 200, (u, v) => en(u, v, 0.1, 0.1, 0.9, 0.9))), null);
  assert.equal(cajaDe(mapa(200, 200, () => false)), null);
});
test('la segunda mirada abre el hueco entre las piernas sin añadir nada lejos', () => {
  const cuerpo = (u, v) => en(u, v, 0.40, 0.40, 0.60, 0.70), hueco = (u, v) => en(u, v, 0.49, 0.60, 0.51, 0.70), raya = (u, v) => en(u, v, 0.62, 0.45, 0.68, 0.46);
  const c = [0.3, 0.3, 0.4, 0.5], cerca = mapa(1000, 1000, (p, q) => { const u = c[0] + p * c[2], v = c[1] + q * c[3]; return (cuerpo(u, v) && !hueco(u, v)) || raya(u, v); });
  const r = juntarCerca(mapa(250, 250, cuerpo), cerca, c, 500, 400), ver = (u, v) => r.d[Math.floor(v * 400) * 500 + Math.floor(u * 500)];
  assert.ok(ver(0.5, 0.65) < 0.1); assert.ok(ver(0.45, 0.65) > 0.95); assert.ok(ver(0.65, 0.455) < 0.05); assert.equal(ver(0.1, 0.1), 0);
});
test('si la segunda mirada ve otra cosa, se queda la primera', () => {
  const r = juntarCerca(mapa(200, 200, (u, v) => en(u, v, 0.4, 0.4, 0.6, 0.7)), mapa(200, 200, (u) => u < 0.2), [0.3, 0.3, 0.4, 0.5], 200, 200);
  assert.ok(r.d[110 * 200 + 100] > 0.95);
});

test('el contorno fino solo cambia la franja del borde', async () => {
  const { afinarContorno, cuadrosDe } = await import('../src/mapas.js');
  const hacer = (w, h, f) => { const d = new Float32Array(w * h); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) d[y * w + x] = f((x + 0.5) / w, (y + 0.5) / h); return { w, h, d }; };
  const lejos = hacer(256, 256, (u) => Math.min(1, Math.max(0, (u - 0.48) / 0.04))), l = cuadrosDe(lejos);
  assert.ok(l.length >= 1 && l.length <= 4); for (const [x, y, w, h] of l) assert.ok(x >= 0 && y >= 0 && x + w <= 1.0001 && y + h <= 1.0001);
  const cuadros = l.map((c) => ({ c, m: hacer(256, 256, (u) => (c[0] + u * c[2] > 0.5 ? 1 : 0)) })), r = afinarContorno(lejos, cuadros, null, 1024, 1024), en = (u, v) => r[Math.floor(v * 1024) * 1024 + Math.floor(u * 1024)];
  assert.equal(en(0.1, 0.5), 0); assert.equal(en(0.9, 0.5), 1); assert.ok(en(0.493, 0.5) < 0.1 && en(0.507, 0.5) > 0.9);
  const malos = afinarContorno(lejos, l.map((c) => ({ c, m: hacer(64, 64, () => 0) })), null, 1024, 1024); assert.ok(malos[512 * 1024 + 700] > 0.95);   // un cuadro que no ve a nadie se descarta
});
