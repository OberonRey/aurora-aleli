import test from 'node:test'; import assert from 'node:assert/strict';
import { centrar, teclaMarca, vecina } from '../src/recorrer.js';
test('al comparar, la foto no se aleja de su hueco', () => { assert.equal(centrar(0.1, 500, 1000), 0.5); assert.equal(centrar(0, 4000, 1000), 0.125); assert.equal(centrar(1, 4000, 1000), 0.875); assert.equal(centrar(0.4, 4000, 1000), 0.4); });
test('al avanzar se saltan las fotos que ya se ven', () => { const o = ['a', 'b', 'c', 'd']; assert.equal(vecina(o, 'a', ['a', 'b'], 1), 'c'); assert.equal(vecina(o, 'c', ['c', 'b'], -1), 'a'); assert.equal(vecina(o, 'd', ['d'], 1), null); });
test('solo P, X y U marcan fotos', () => { assert.deepEqual(['p', 'x', 'u', 'a'].map(teclaMarca), [1, -1, 0, null]); });
