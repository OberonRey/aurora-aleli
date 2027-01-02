import test from 'node:test';
import assert from 'node:assert/strict';
import { AJUSTES } from '../src/motor/ajustes.js';
import * as C from '../src/motor/capas.js';

const foto = { ...AJUSTES, pelicula: 'jara', exposicion: 0.5, recorte: [0, 0, 0.5, 1] };
test('sin capas, la pila es la foto tal cual', () => { const l = C.pila(foto); assert.equal(l.length, 1); assert.equal(l[0].a, foto); });
test('una capa nueva empieza vacía y no cambia nada', () => {
  const a = C.anadir(foto); assert.equal(a.capas.length, 2); assert.equal(a.capa, 1); assert.equal(a.pelicula, 'neutra'); assert.equal(a.grano, 0); assert.equal(a.exposicion, 0); assert.deepEqual(a.recorte, foto.recorte);
  assert.equal(C.pila(a).length, 1); assert.equal(C.pila(a)[0].a.pelicula, 'jara'); assert.equal(C.peliculaDe(a), 'jara');
});
test('cada capa guarda lo suyo al pasar de una a otra', () => {
  let a = { ...C.anadir(foto), pelicula: 'trigo', grano: 60, vidrio: 'cristal' }; a = { ...C.anadir(a), arcoiris: 40 };
  const l = C.pila(a); assert.deepEqual(l.map((c) => c.a.pelicula), ['jara', 'trigo', 'neutra']); assert.equal(l[1].a.vidrio, 'cristal'); assert.equal(l[1].a.recorte, null); assert.equal(l[0].a.recorte.length, 4);
  a = C.elegir(a, 0); assert.equal(a.pelicula, 'jara'); assert.equal(a.vidrio, ''); a = { ...a, contraste: 20 }; a = C.elegir(a, 1); assert.equal(a.grano, 60); assert.equal(a.contraste, 0);
  const q = C.pila(a); assert.equal(q[0].a.contraste, 20); assert.equal(q[2].a.arcoiris, 40); assert.equal(C.elegir(C.elegir(a, 2), 1).vidrio, 'cristal');
});
test('ocultar, mover, duplicar y quitar', () => {
  let a = { ...C.anadir(foto, { nombre: 'A' }), fuga: 30 }; a = { ...C.anadir(a, { nombre: 'B' }), niebla: 30 };
  assert.deepEqual(C.pila(C.retocar(a, 1, { oculta: true })).map((c) => c.a.niebla), [0, 30]);
  const m = C.mover(a, 2, 1); assert.deepEqual(m.capas.map((c) => c.nombre), ['Foto', 'B', 'A']); assert.equal(m.capa, 1); assert.equal(m.niebla, 30); assert.equal(C.mover(a, 0, 2), a); assert.equal(C.mover(a, 1, 0), a);
  const d = C.duplicar(a, 1); assert.equal(d.capas.length, 4); assert.equal(d.capa, 2); assert.equal(d.fuga, 30); assert.equal(new Set(d.capas.map((c) => c.id)).size, 4);
  const b = C.duplicar(a, 0); assert.equal(b.pelicula, 'jara'); assert.equal(b.grano, 100); assert.equal(b.capa, 1);
  const q = C.quitar(C.quitar(a, 2), 1); assert.equal(q.capas, null); assert.equal(q.pelicula, 'jara'); assert.equal(q.exposicion, 0.5); assert.deepEqual(q, foto);
});
test('no hay más capas que el tope', () => { let a = foto; for (let i = 0; i < 20; i++) a = C.anadir(a); assert.equal(a.capas.length, C.MAX_CAPAS); });
test('la pausa y la opacidad cero apagan, y la clave cambia con lo de cada capa', () => {
  const a = { ...C.anadir(foto), vidrio: 'cristal', fuga: 10 }, k = C.pila(a)[1].clave; assert.notEqual(k, C.pila({ ...a, fuga: 11 })[1].clave); assert.equal(C.pila(a)[0].clave, C.pila({ ...a, fuga: 11 })[0].clave);
  assert.equal(C.pila(C.retocar(a, 1, { op: 0 })).length, 1); assert.equal(C.pila({ ...a, pausa: ['vidrio', 'fuga'] }).length, 1); assert.equal(C.pila(C.retocar(C.anadir(foto), 1, { modo: 'multiplicar' })).length, 2);
});

test('la película aguanta una capa más luminosa que el blanco', async () => {
  const { readFileSync } = await import('node:fs');
  const t = readFileSync(new URL('../src/motor/shaders.js', import.meta.url), 'utf8'), linea = t.match(/if \(u_camara\) \{ (vec3 c = .*?) return (.*?); \}/);
  assert.ok(linea, 'la curva inversa de cámara cambió de forma: revisa que siga acotada');
  const js = (s) => s.replace(/vec3 c/, 'const c').replace(/vec3\(([^()]*)\)/g, '($1)').replace(/\b(min|max|pow)\(/g, 'Math.$1(');
  const f = new Function('y', 'GRIS', `${js(linea[1])} return ${js(linea[2])};`);
  let antes = -1; for (let y = 0; y <= 40; y += 0.01) { const x = f(y, 0.18); assert.ok(Number.isFinite(x) && x >= antes, `y=${y} da ${x}`); antes = x; }
  assert.ok(Math.abs(f(0.5, 0.18) - 0.18 * (0.45 / 0.55 / (0.162 / 0.838)) ** (1 / 1.7)) < 1e-9);
});
