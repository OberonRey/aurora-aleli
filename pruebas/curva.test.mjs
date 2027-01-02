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
import { abrirPapeles, abrirTablas, codificar, filtros, sobrePapel, deCamara, revelarDatos } from '../src/motor/curva.js';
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

// ---- Papeles y filtros ----
import { PAPELES } from '../src/motor/peliculas.js';
const bin = (r) => { const b = readFileSync(new URL(r, dir)); return b.buffer.slice(b.byteOffset, b.byteOffset + b.length); };
const papeles = abrirPapeles(JSON.parse(readFileSync(new URL('papeles.json', dir), 'utf8')), bin('papeles.bin'));
const Y3 = (c) => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2], gris = (k) => Array(3).fill(0.18 * 2 ** k);
const deColor = PELICULAS.filter((p) => p.datos && !p.mono && indice[p.datos].papel);

test('papeles.bin está completo', () => {
  const meta = JSON.parse(readFileSync(new URL('papeles.json', dir), 'utf8'));
  const n = Object.values(meta.papeles).reduce((s, p) => s + p.nc ** 3 * 3, 0) + deColor.length * PAPELES.length * meta.nb ** 3 * 3;
  assert.equal(bin('papeles.bin').byteLength, n * 2); assert.deepEqual(Object.keys(meta.papeles).sort(), PAPELES.map((p) => p.id).sort());
});
for (const peli of deColor) test(`${peli.nombre}: se copia bien en los ocho papeles`, () => {
  const p = abrirTablas(indice[peli.datos], bin(`${peli.datos}.bin`));
  assert.equal(sobrePapel(p, peli.datos, '', papeles), p); assert.equal(sobrePapel(p, peli.datos, papeles.base[p.papel], papeles), p);
  for (const { id } of PAPELES) {
    if (papeles.base[p.papel] === id) continue;
    const m = sobrePapel(p, peli.datos, id, papeles); assert.notEqual(m, p);
    cerca(Y3(revelarDatos(m, gris(0))), 0.18, 0.003, `${id}: gris`);
    assert.ok(codificar(Y3(revelarDatos(m, [0, 0, 0]))) * 255 < 8, `${id}: negro`);
    assert.ok(codificar(Y3(revelarDatos(m, gris(8)))) * 255 > 235, `${id}: blanco`);
    let antes = -1; for (let ev = -8; ev <= 7; ev += 0.25) { const y = Y3(revelarDatos(m, gris(ev))); assert.ok(y >= antes - 2e-3, `${id} a ${ev}`); antes = y; }
  }
});
test('los filtros quitan su color a la copia y casi no cambian el brillo', () => {
  for (const peli of deColor) {
    const p = abrirTablas(indice[peli.datos], bin(`${peli.datos}.bin`)), f = (a, m) => revelarDatos(p, gris(0), 0, filtros(a, m)), [r, g, b] = f(0, 0), am = f(20, 0), ma = f(0, 20);
    assert.ok(am[2] / am[1] > (b / g) * 1.1, `${peli.id}: amarillo`); assert.ok(ma[1] / ma[0] > (g / r) * 1.1, `${peli.id}: magenta`);
    for (const c of [am, ma]) assert.ok(Math.abs(Math.log2(Y3(c) / 0.18)) < 0.75, `${peli.id}: brillo ${Y3(c)}`);
  }
});
test('el blanco y negro con datos es neutro', () => {
  for (const peli of PELICULAS.filter((p) => p.mono)) {
    const p = abrirTablas(indice[peli.datos], bin(`${peli.datos}.bin`));
    for (const x of [[0.3, 0.1, 0.05], [0.05, 0.3, 0.1], [0.02, 0.05, 0.4], [1, 1, 1]]) { const c = revelarDatos(p, x); assert.ok(Math.max(...c) - Math.min(...c) < 2e-3, `${peli.id} ${c}`); }
  }
});
