import test from 'node:test'; import assert from 'node:assert/strict';
import { aireDe, claveLocales, hayLocales, mideRelieve, valoresZonas } from '../src/motor/locales.js';
import { AJUSTES } from '../src/motor/motor.js';
import { asasZona, juntarZonas, nombresDe, nueva, sinZona, trazosDe } from '../src/zonas.js';
import { cieloDe } from '../src/mapas.js';

const con = (zonas) => ({ ...AJUSTES, zonas });
test('sin zonas ni presencia no se calcula nada', () => {
  assert.ok(!hayLocales(AJUSTES) && !mideRelieve(AJUSTES) && claveLocales(AJUSTES) === 0);
  assert.ok(hayLocales({ ...AJUSTES, claridad: 5 }) && mideRelieve({ ...AJUSTES, neblina: -5 }));
  const z = con([{ id: 'a', tipo: 'pincel', v: { exp: 1 } }]); assert.ok(hayLocales(z) && !mideRelieve(z));
  assert.ok(mideRelieve(con([{ id: 'a', tipo: 'luz', rango: [0, 40, 20], v: {} }])));
});
test('una zona oculta o sin cambios no altera la foto, y nunca pasan de ocho', () => {
  const de = (z) => valoresZonas(con([z])).forma[3];
  assert.equal(de({ id: 'a', tipo: 'circulo', g: [0.5, 0.5, 0.2, 0.2, 0], v: { exp: 1 } }), 1); assert.equal(de({ id: 'a', tipo: 'pincel', fuerza: 40, v: { exp: 1 } }), 0.4);
  assert.equal(de({ id: 'a', tipo: 'pincel', v: {} }), 0); assert.equal(de({ id: 'a', tipo: 'pincel', oculta: 1, v: { exp: 1 } }), 0);
  const v = valoresZonas(con(Array.from({ length: 11 }, (_, i) => ({ id: `${i}`, tipo: 'sujeto', v: { sat: 10 } })))); assert.equal(v.n, 8); assert.equal(v.luz.length, 32); assert.equal(v.balance.length, 72);
});
test('unos datos incompletos no meten números imposibles en la imagen', () => {
  const v = valoresZonas(con([{ id: 'a', tipo: 'circulo', v: { exp: 1 } }, { id: 'b', tipo: 'color', v: { tem: 50 } }, { id: 'c', tipo: 'inventada', rango: [], v: { con: 3 } }]));
  for (const [k, l] of Object.entries(v)) if (Array.isArray(l)) assert.ok(l.every(Number.isFinite), k);
});
test('al quitar una zona se va también lo que se pintó en ella', () => {
  const a = { ...con([{ id: 'a', tipo: 'pincel' }, { id: 'b', tipo: 'cielo' }]), trazos: [{ z: trazosDe('a') }, { z: 'sujeto' }] };
  assert.deepEqual(sinZona(a, 'a'), { zonas: [{ id: 'b', tipo: 'cielo' }], trazos: [{ z: 'sujeto' }] }); assert.deepEqual(sinZona({ ...a, zonas: a.zonas.slice(0, 1), trazos: a.trazos.slice(0, 1) }, 'a'), { zonas: null, trazos: null });
  assert.deepEqual(nombresDe([{ tipo: 'luz' }, { tipo: 'cielo' }, { tipo: 'luz' }]), ['Por luz 1', 'Cielo', 'Por luz 2']);
});
test('pegar un revelado respeta lo pintado a mano en cada foto', () => {
  const l = (...t) => t.map((tipo, i) => ({ id: tipo + i, tipo })), t = (q) => q?.map((z) => z.tipo) ?? null;
  assert.deepEqual(t(juntarZonas(l('pincel', 'cielo'), l('objeto', 'fondo'))), ['pincel', 'fondo']); assert.equal(juntarZonas(null, l('pincel')), null); assert.equal(juntarZonas(l('pincel'), Array(12).fill({ tipo: 'luz' })).length, 8);
});
test('cada tirador deja la zona justo donde se suelta', () => {
  const tam = { w: 600, h: 400 }, m = { aFotoDe: (x, y) => [x * 600, y * 400], aArchivoDe: (x, y) => [x / 600, y / 400], tam };
  const d = con([nueva('degradado', 'a', tam)]), [A, B, M] = asasZona(d, 'a', m).filter((q) => q.tipo);
  assert.deepEqual(A.mueve(60, 40).zonas[0].g, [0.1, 0.1, 0.5, 0.5]); assert.deepEqual(B.mueve(60, 40).zonas[0].g, [0.5, 0, 0.1, 0.1]); assert.deepEqual(M.mueve(M.x + 60, M.y).zonas[0].g, [0.6, 0, 0.6, 0.5]);
  const c = con([{ ...nueva('circulo', 'a', tam), g: [0.5, 0.5, 0.2, 0.1, 90] }]), [G, L, , C] = asasZona(c, 'a', m).filter((q) => q.tipo);
  assert.ok(Math.abs(G.mueve(G.x, G.y).zonas[0].g[4] - 90) < 0.01); assert.ok(Math.abs(L.mueve(L.x, L.y).zonas[0].g[2] - 0.2) < 1e-4 && Math.abs(L.y - 320) < 0.01); assert.deepEqual(C.mueve(0, 0).zonas[0].g.slice(0, 2), [0, 0]);
  assert.deepEqual(nueva('degradado', 'a', tam, 1).g, [0, 0.5, 0.5, 0.5]);
});
test('el velo sale de lo más lejano y casi sin color', () => {
  const w = 20, h = 20, px = new Float32Array(w * h * 4); for (let i = 0; i < w * h; i++) px.set(i < w * 8 ? [0.8, 0.9, 1.1, 1] : [0.3, 0.05, 0.02, 1], i * 4);
  const a = aireDe(px, w, h); assert.ok(a[0] > 0.8 && a[2] < 1.05 && a[2] > a[0]);
});
test('encuentra el cielo desde el borde de arriba, aunque la cámara estuviera girada, y no lo inventa', () => {
  const w = 90, h = 60, hace = (es) => { const rgba = new Uint8ClampedArray(w * h * 4), y = new Float32Array(w * h), d = new Float32Array(w * h); for (let i = 0; i < w * h; i++) { const c = es(i % w, Math.floor(i / w)); rgba.set(c ? [90, 140, 220, 255] : [90, 80, 40, 255], i * 4); y[i] = c ? 0.52 : 0.3; d[i] = c ? 0 : 0.5; } return { w, h, rgba, y, d }; };
  for (const con of [1, 0]) {
    const q = hace((x, y) => y < 25), m = cieloDe({ ...q, d: con ? q.d : null }); assert.ok(m[5 * w + 40] > 0.95 && m[50 * w + 40] < 0.05);
    const g = hace((x) => x < 30), n = cieloDe({ ...g, d: con ? g.d : null, arriba: 1 }); assert.ok(n[40 * w + 5] > 0.95 && n[40 * w + 80] < 0.05);
  }
  assert.equal(cieloDe({ ...hace(() => false), d: null }), null);
});
