import test from 'node:test'; import assert from 'node:assert/strict';
import { hayNitidez, mideRelieve, valoresZonas } from '../src/motor/locales.js';
import { AJUSTES } from '../src/motor/motor.js';
import { DESTINOS, nitidezFinal } from '../src/motor/exportar.js';
import { PESTANAS } from '../src/controles.js';

const zona = (v, mas = {}) => ({ ...AJUSTES, zonas: [{ id: 'a', tipo: 'sujeto', v, ...mas }] });
test('el detalle solo se mide si algo lleva nitidez', () => {
  assert.ok(!hayNitidez(AJUSTES) && hayNitidez({ ...AJUSTES, nitidez: 1 }) && hayNitidez(zona({ nit: 20 })));
  assert.ok(!hayNitidez(zona({ nit: -20 })) && !hayNitidez(zona({ nit: 20 }, { oculta: 1 })));
  assert.ok(!mideRelieve(zona({ nit: 20 })));
  assert.deepEqual(valoresZonas(zona({ nit: 40 })).nit, [0.4]);
});
test('el radio y la protección aparecen al usar la nitidez', () => {
  const s = PESTANAS.luz.flatMap((q) => q.controles), de = (id) => s.find((c) => c.id === id);
  for (const id of ['radioNitidez', 'lisasNitidez']) { assert.ok(id in AJUSTES); assert.ok(!de(id).si(AJUSTES) && de(id).si({ ...AJUSTES, nitidez: 10 })); }
});
test('la nitidez final depende del destino y de la cantidad', () => {
  assert.equal(nitidezFinal({}), undefined); assert.equal(nitidezFinal({ destino: '', fuerza: 3 }), undefined); assert.equal(nitidezFinal({ destino: 'otro' }), undefined);
  for (const k of Object.keys(DESTINOS)) { const [s, m, a] = [1, 2, 3].map((fuerza) => nitidezFinal({ destino: k, fuerza })[1]); assert.ok(0 < s && s < m && m < a && a < 3); }
  assert.ok(nitidezFinal({ destino: 'papel' })[0] > nitidezFinal({ destino: 'pantalla' })[0]);
});
