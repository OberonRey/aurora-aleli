import test from 'node:test';
import assert from 'node:assert/strict';
import { PELICULAS } from '../src/motor/peliculas.js';
import { A_TRABAJO, aEscena, aPantalla, balance, inversa, mul, mulM, preparar, revelar } from '../src/motor/curva.js';

const cerca = (a, b, tol, msg) => assert.ok(Math.abs(a - b) <= tol, `${msg}: ${a} frente a ${b}`);
const deFilm = PELICULAS.filter((p) => !p.neutra && !p.datos);

test('sin película, la foto no cambia', () => {
  for (let i = 0; i <= 255; i++) cerca(aPantalla(aEscena(i / 255)), i / 255, 1e-9, `nivel ${i}`);
});

for (const peli of deFilm) {
  const p = preparar(peli);
  test(`${peli.nombre}: negro, gris y blanco caen en su sitio`, () => {
    const g = revelar(p, Array(3).fill(aEscena(0.18)));
    const b = revelar(p, Array(3).fill(aEscena(1)));
    const n = revelar(p, [0, 0, 0]);
    for (let c = 0; c < 3; c++) {
      cerca(n[c], peli.negro[c], 1e-4, 'negro');
      cerca(g[c], peli.gris[c], 1e-4, 'gris');
      cerca(b[c], peli.blanco[c], 1e-4, 'blanco');
    }
  });
  test(`${peli.nombre}: más luz nunca oscurece`, () => {
    let antes = [-1, -1, -1];
    for (let ev = -12; ev <= 8; ev += 0.05) {
      const y = revelar(p, Array(3).fill(0.18 * 2 ** ev));
      for (let c = 0; c < 3; c++) {
        assert.ok(Number.isFinite(y[c]) && y[c] >= antes[c] - 1e-9, `canal ${c} a ${ev.toFixed(2)} EV`);
      }
      antes = y;
    }
  });
  test(`${peli.nombre}: aguanta colores extremos`, () => {
    for (const x of [[0, 0, 0], [4, 0, 0], [0, 4, 0], [0, 0, 4], [64, 64, 64]]) {
      for (const v of revelar(p, x)) assert.ok(v >= 0 && v < 1.6, `${x} -> ${v}`);
    }
  });
}

test('el balance de blancos es neutro en cero y cálido hacia la derecha', () => {
  assert.deepEqual(mul(balance(0, 0), [1, 1, 1]), [1, 1, 1]);
  for (const v of mul(mulM(inversa(A_TRABAJO.p3), A_TRABAJO.p3), [0.2, 0.5, 0.9])) assert.ok(Number.isFinite(v));
  for (const e of ['srgb', 'p3']) for (const v of mul(A_TRABAJO[e], [1, 1, 1])) cerca(v, 1, 1e-4, `blanco ${e}`);
  const [r, , b] = mul(balance(50, 0), [1, 1, 1]);
  assert.ok(r > 1 && b < 1);
  const m = mul(balance(0, 50), [1, 1, 1]);
  assert.ok(m[0] > m[1] && m[2] > m[1], 'tinte positivo = magenta');
});

// ---- Películas con datos ----
import { readFileSync } from 'node:fs';
import { abrirTablas, codificar, deCamara, revelarDatos } from '../src/motor/curva.js';
const dir = new URL('../src/peliculas/', import.meta.url);
const indice = JSON.parse(readFileSync(new URL('indice.json', dir), 'utf8'));

for (const peli of PELICULAS.filter((p) => p.datos)) {
  const meta = indice[peli.datos];
  const b = readFileSync(new URL(`${peli.datos}.bin`, dir));
  const m = abrirTablas(meta, b.buffer.slice(b.byteOffset, b.byteOffset + b.length));
  const Y = (c) => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
  test(`${peli.nombre}: tablas completas y fieles a la simulación`, () => {
    assert.equal(m.A.length + m.B.length + (m.C?.length ?? 0), (meta.na ** 3 + meta.nb ** 3 + meta.nc ** 3) * 3);
    assert.ok(meta.error.medio < 0.6 && meta.error.p99 < 3, JSON.stringify(meta.error));
  });
  test(`${peli.nombre}: gris medio en su sitio, negro firme y blanco limpio`, () => {
    cerca(Y(revelarDatos(m, [0.18, 0.18, 0.18])), 0.18, 0.002, 'gris');
    assert.ok(codificar(Y(revelarDatos(m, [0, 0, 0]))) * 255 < 8, 'negro');
    const w = codificar(Y(revelarDatos(m, Array(3).fill(deCamara(1))))) * 255;
    assert.ok(w > 235 && w <= 255, `blanco ${w}`);
  });
  test(`${peli.nombre}: más luz nunca oscurece`, () => {
    let antes = -1;
    for (let ev = -8; ev <= 7; ev += 0.1) {
      const y = Y(revelarDatos(m, Array(3).fill(0.18 * 2 ** ev)));
      assert.ok(y >= antes - 2e-3, `a ${ev.toFixed(1)} EV: ${antes} -> ${y}`);
      antes = y;
    }
  });
}
