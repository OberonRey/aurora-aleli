import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { buscarPerfil, cuerpoComprobado, mismaFocal, parecido, perfilDeCamara } from '../src/lentes.js';
import { AJUSTES } from '../src/motor/motor.js';
import { lente } from '../src/motor/geometria.js';

globalThis.fetch = async (u) => ({ json: async () => JSON.parse(fs.readFileSync(u, 'utf8')) });
const de = (objetivo, focal, extra = {}) => buscarPerfil({ marca: 'Sony', modelo: 'ILCE-7RM4', objetivo, focal, apertura: 5.6, ...extra });

test('no confunde lentes de distinta focal', async () => {
  assert.ok(!mismaFocal('E 11-20mm F2.8 B060', 'E 20mm f/2.8')); assert.ok(mismaFocal('E 24mm F2.8 F051', 'E 24mm F2.8')); assert.ok(mismaFocal('Summicron-M 1:2/28 ASPH.', 'FE 28mm F2'));
  assert.doesNotMatch((await de('E 11-20mm F2.8 B060', 15))?.nombre ?? '', /E 20mm/);
});
test('entre medidas de la misma lente toma la que cubre el sensor', async () => {
  assert.equal((await de('E 10-18mm f/4 OSS', 12)).recorteLente, 1);
  assert.ok((await de('E 10-18mm f/4 OSS', 12, { modelo: 'ILCE-6000' })).recorteLente > 1.4);
});
test('la coma y el punto decimal valen igual', () => assert.equal(parecido('Distagon T* 2,8/21 ZE', 'Distagon T* 2.8/21 ZE'), 1));
test('solo se fía de la tabla de la cámara en los cuerpos comprobados', () => {
  for (const m of ['ILCE-7RM4', 'ILCE-7RM4A', 'ILCE-7M3']) assert.ok(cuerpoComprobado(m), m);
  for (const m of ['ILCE-7CR', 'ILCE-7RM5', 'ILCE-7RM6', 'ILCE-7M4', 'ILCE-7RM40', '', undefined]) assert.ok(!cuerpoComprobado(m), m);
});
test('el perfil de la cámara sigue sus medidas y no deja huecos al corregir', () => {
  const distorsion = [14, 0, -32, -72, -129, -194, -277, -363, -464, -568, -683, -794, -916, -1031, -1157, -1276], aberracion = [...Array(16).fill(256), ...Array(16).fill(-128)], vineteo = [0, 64, 192, 416, 768, 1280, 1952, 2784, 3776, 4896, 6048, 7168, 8224, 9248, 10176, 11104];
  const W = 9568, H = 6376, p = perfilDeCamara({ distorsion, aberracion, vineteo }, W, H, 'Lente'), R = Math.hypot(W, H) / H, media = Math.hypot(W, H) / 2;
  distorsion.forEach((v, i) => { const s = (i / 15) * 0.9933, r = s * R, f = p.d + r * (p.c + r * (p.b + r * (p.a + r * p.e))); assert.ok(Math.abs(f - 1 - v / 16384) * s * media < 1.6); });
  assert.ok(Math.abs(p.tcaR[0] - 1 - 256 / 2 ** 21) < 1e-6 && Math.abs(p.tcaB[0] - 1 + 128 / 2 ** 21) < 1e-6);
  const L = lente(p, { ...AJUSTES, lente: true }, W, H), r = media * L.escala * L.radio, f = L.q[3] + r * (L.q[2] + r * (L.q[1] + r * (L.q[0] + r * L.q[4])));
  assert.ok(r * f <= media * L.radio * 1.0005); 
  const esquina = (q) => Math.log2(1 + q.vin[0] + q.vin[1] + q.vin[2]), mitad = perfilDeCamara({ distorsion, aberracion, vineteo, vineteoHecho: true }, W, H);
  assert.ok(esquina(p) < -1.3 && Math.abs(esquina(mitad) - esquina(p) / 2) < 0.06);
});
