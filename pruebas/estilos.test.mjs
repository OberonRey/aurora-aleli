// Las clases que comparten varias salas no pueden recibir reglas pensadas para una sola.
import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs';
const css = fs.readFileSync('src/estilos.css', 'utf8');
test('ninguna regla suelta estira los lienzos del panel de Revelar', () => {
  for (const c of ['hoja', 'hueco', 'seccion', 'panel', 'opciones']) assert.doesNotMatch(css, new RegExp(`^\\.${c} canvas\\b`, 'm'), `.${c} canvas`);
});
test('las llaves de la hoja de estilos están equilibradas', () => assert.equal(css.split('{').length, css.split('}').length));
