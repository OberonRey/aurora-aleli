import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { AJUSTES } from '../src/motor/motor.js';
import { aplicar, encuadre, ajustarRecorte, recorteDe, lente } from '../src/motor/geometria.js';
import { monotona, tablaTono, deRueda } from '../src/motor/tono.js';
import { medidas } from '../src/motor/marco.js';
import { parecido, perfilEn } from '../src/lentes.js';

const cerca = (a, b, e = 1e-6) => assert.ok(Math.abs(a - b) < e, `${a} frente a ${b}`);
const A = { ...AJUSTES };

test('sin ajustes, cada píxel queda en su sitio', () => {
  const e = encuadre(A, 600, 400);
  assert.deepEqual([e.w, e.h], [600, 400]);
  for (const [x, y] of [[0, 0], [123, 45], [600, 400]]) { const q = aplicar(e.M, x, y); cerca(q[0], x); cerca(q[1], y); }
});
test('girar a la derecha lleva la esquina inferior izquierda arriba a la izquierda', () => {
  const e = encuadre({ ...A, giro: 1 }, 600, 400);
  assert.deepEqual([e.w, e.h], [400, 600]);
  const q = aplicar(e.M, 0, 0); cerca(q[0], 0); cerca(q[1], 400);
});
test('cuatro giros y dos volteos dejan la foto igual', () => {
  const e = encuadre({ ...A, giro: 2, voltear: true }, 600, 400), q = aplicar(e.M, 10, 20);
  cerca(q[0], 10); cerca(q[1], 380);
});
test('al enderezar no asoman esquinas vacías', () => {
  for (const extra of [{ angulo: 7 }, { angulo: -30 }, { perspV: 60 }, { perspH: -80, angulo: 4, giro: 1 }]) {
    const a = ajustarRecorte({ ...A, ...extra }, 600, 400), e = encuadre(a, 600, 400);
    for (const [x, y] of [[0, 0], [e.w, 0], [0, e.h], [e.w, e.h]]) { const [u, v] = aplicar(e.M, x, y); assert.ok(u > -2 && v > -2 && u < 602 && v < 402, JSON.stringify([extra, u, v])); }
    assert.ok(e.w > 120, 'no recorta de más');
  }
});
test('las proporciones de recorte son exactas', () => {
  for (const [giro, p] of [[0, 1], [0, 16 / 9], [1, 4 / 5]]) { const e = encuadre(recorteDe({ ...A, giro }, 6000, 4000, p), 6000, 4000); cerca(e.w / e.h, p, 1e-3); }
});
test('una lente nula no cambia nada y un barril se corrige sin huecos', () => {
  assert.equal(lente(null, A, 600, 400), null);
  const L = lente(null, { ...A, distorsion: 60 }, 600, 400), r = Math.hypot(300, 200) * L.escala * L.radio;
  const f = L.q[3] + L.q[1] * r * r;
  assert.ok(r * f <= Math.hypot(300, 200) * L.radio + 0.02);
});
test('la curva pasa por sus puntos y no se ondula', () => {
  const f = monotona([[0, 0], [0.25, 0.1], [0.75, 0.9], [1, 1]]);
  cerca(f(0.25), 0.1); cerca(f(0.75), 0.9);
  for (let i = 1, a = 0; i <= 100; i++) { const y = f(i / 100); assert.ok(y >= a - 1e-9); a = y; }
});
test('una curva recta y unas ruedas centradas no cambian el color', () => {
  assert.equal(tablaTono(A), null);
  const t = tablaTono({ curvas: { m: [[0, 0], [1, 1]] }, ruedas: { s: [0, 0, 0], m: [0, 0, 0], a: [0, 0, 0] } });
  for (let i = 0; i < 1024; i += 31) cerca(t[i * 4 + 1], i / 1023, 1e-5);
});
test('las ruedas no alteran la luz', () => { const c = deRueda([0.4, 0.3]); cerca(0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2], 0); });
test('la instantánea cuadrada guarda sus medidas reales', () => { const m = medidas('cuadrada', 790, 790); assert.deepEqual([m.W, m.H, m.x, m.y], [880, 1070, 45, 65]); });
test('reconoce lentes escritas de distinta forma', () => {
  assert.ok(parecido('EF24-70mm f/2.8L II USM', 'Canon EF 24-70mm f/2.8L II USM') > 0.9);
  assert.ok(parecido('EF24-70mm f/2.8L II USM', 'Canon EF 70-200mm f/2.8L IS II USM') < 0.85);
});
test('interpola el perfil a la focal pedida', () => {
  const { lentes } = JSON.parse(fs.readFileSync(new URL('../src/lentes/lentes.json', import.meta.url)));
  const l = lentes.find((q) => q[1] === 'Canon EF 24-70mm f/2.8L II USM');
  assert.ok(l); const p = perfilEn(l, 1, l[4][0][0], 2.8); cerca(p.b, l[4][0][2]);
});
test('al recortar a lo ancho se quita más de abajo que de arriba', () => {
  const [x, y, w, h] = recorteDe({ ...A }, 4000, 6000, 1).recorte; assert.ok(Math.abs(x + w / 2 - 0.5) < 1e-6); assert.ok(y < 1 - y - h && y > 0);
});
