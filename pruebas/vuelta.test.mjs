import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs';
import { xmp, xmpDerecho, directorios } from '../src/motor/exif.js';
// Se prueban las funciones puras: el resto del módulo necesita la ventana.
const t = fs.readFileSync(new URL('../src/vuelta.js', import.meta.url), 'utf8').match(/export const (siguiente|sumar) = .*;/g).map((x) => x.replace('export const', 'const')).join('\n');
const { siguiente, sumar } = new Function(`${t}; return { siguiente, sumar }`)();

test('la cola pasa a la siguiente pendiente y da la vuelta', () => {
  assert.equal(siguiente([{ hecha: true }, {}, {}], 2), 1); assert.equal(siguiente([{}, { hecha: true }], 0), 0); assert.equal(siguiente([{ hecha: true }], 0), -1);
});
test('lo que llega se suma, sin repetir, y empieza de cero si todo estaba hecho', () => {
  assert.deepEqual(sumar([{ id: 'a' }, { id: 'b', hecha: true }], [{ id: 'b' }, { id: 'c' }]).map((q) => [q.id, !!q.hecha]), [['a', false], ['b', false], ['c', false]]);
  assert.deepEqual(sumar([{ id: 'a', hecha: true }], [{ id: 'c' }, { id: 'c', n: 2 }]), [{ id: 'c', n: 2 }]);
});
test('conserva los datos de Lightroom y endereza la orientación', () => {
  const b = new TextEncoder().encode('<x tiff:Orientation="6" a="ñ"><tiff:Orientation>8</tiff:Orientation>'), r = xmpDerecho(b);
  assert.equal(new TextDecoder().decode(r), '<x tiff:Orientation="1" a="ñ"><tiff:Orientation>1</tiff:Orientation>'); assert.equal(xmp({ xmp: r, autor: 'Otra persona' }), r);
  assert.ok(directorios({ marca: 'X', xmp: r }).bytes.length > 20);
});
