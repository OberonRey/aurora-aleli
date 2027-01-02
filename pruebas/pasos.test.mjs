import test from 'node:test'; import assert from 'node:assert/strict';
import { nombrarPaso } from '../src/pasos.js'; import { AJUSTES } from '../src/motor/ajustes.js'; import { PROPIAS, DE_FOTO, anadir, elegir, mover, quitar, retocar } from '../src/motor/capas.js'; import { PELICULAS } from '../src/motor/peliculas.js';
const A = { ...AJUSTES }, con = (c, a = A) => ({ ...a, ...c }), n = (x, y) => { const r = nombrarPaso(x, y); return [r.texto, r.valor, r.capa].filter(Boolean).join(' | '); };
test('cada ajuste se lee como su control', () => {
  assert.equal(n(A, con({ exposicion: 0.5 })), 'Exposición | +0,50'); assert.equal(n(A, con({ contraste: -12 })), 'Contraste | −12');
  const p = PELICULAS.find((q) => !q.neutra); assert.equal(n(A, con({ pelicula: p.id })), `Película | ${p.nombre}`); assert.equal(n(con({ pelicula: p.id }), A), 'Película | Sin película');
  assert.equal(n(A, con({ optica: 'petalos' })), 'Lente | Pétalos'); assert.equal(n(A, con({ curvas: { m: [[0, 0], [1, 1]] } })), 'Curvas');
});
test('un nombre repetido lleva delante su apartado', () => {
  assert.equal(n(A, con({ arcoiris: 40 })), 'Arcoíris sobre la foto | 40'); assert.equal(n(A, con({ movimiento: 40 })), 'Movimiento | 40'); assert.equal(n(A, con({ vidrio: 'cristal' })), 'Prisma | Cristal'); assert.equal(n(con({ vidrio: 'cristal' }), A), 'Prisma | Ninguno');
  const v = con({ vidrio: 'cristal' }); assert.match(n(v, con({ fuerzaVidrio: 80 }, v)), /^Desplazamiento \| 80/); const w = con({ vidrio: 'acanalado' }); assert.match(n(w, con({ fuerzaVidrio: 80 }, w)), /fuerza \| 80/i);
});
test('girar y enderezar cuentan como un paso aunque muevan el recorte', () => {
  assert.equal(n(A, con({ giro: 1, recorte: [0, 0, 0.5, 0.5] })), 'Girar | 90°'); assert.equal(n(A, con({ angulo: 2.5, recorte: [0.1, 0.1, 0.8, 0.8] })), 'Ángulo | +2,5°'); assert.equal(n(A, con({ temperatura: 5, tinte: 3 })), 'Balance de blancos');
});
test('capas: añadir, cambiar, ordenar y quitar', () => {
  const b = anadir(A), c = anadir(b); assert.equal(n(A, b), 'Añadir capa | Capa 1'); assert.equal(n(b, c), 'Añadir capa | Capa 2');
  assert.equal(n(c, { ...c, contraste: 20 }), 'Contraste | +20 | Capa 2'); assert.equal(n(elegir(c, 0), { ...c, contraste: 20 }), 'Contraste | +20 | Capa 2', 'elegir otra capa antes no cuenta como cambio');
  assert.equal(n(c, retocar(c, 1, { op: 60 })), 'Opacidad de la capa | 60 % | Capa 1'); assert.equal(n(c, mover(c, 2, 1)), 'Ordenar capas'); assert.equal(n(c, quitar(c, 1)), 'Quitar capa | Capa 1'); assert.equal(n(c, { ...c, manchas: [[0.1, 0.1]] }), 'Quitar mancha');
});
test('ningún ajuste se queda sin nombre', () => {
  const otro = (v) => (typeof v === 'number' ? v + 1 : typeof v === 'boolean' ? !v : typeof v === 'string' ? `${v}x` : [{ z: 'sujeto' }]);
  for (const k of [...PROPIAS, ...DE_FOTO].filter((q) => !['capas', 'capa'].includes(q))) { const r = nombrarPaso(A, con({ [k]: otro(AJUSTES[k]) })); assert.ok(r.texto && r.texto !== 'Ajuste', k); assert.equal(typeof r.valor, 'string', k); }
});
