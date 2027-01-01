import test from 'node:test';
import assert from 'node:assert/strict';
import { AJUSTES, CORTES, EFECTO_DE, VIDRIOS, activos } from '../src/motor/motor.js';
import { cruda } from '../src/motor/optica.js';
import { MESA_CALEIDO, PRISMAS, TALLA, TIPOS_ARCO, esPrisma, tallaCaleido, vidrioConSujeto } from '../src/motor/prisma.js';
import { NOMBRE_EFECTO, asasDe, facetas } from '../src/efectos.js';
import { PESTANAS, SUBS, camposDe } from '../src/controles.js';

const M = { w: 1500, h: 1000 }, CTX = { aFotoDe: (x, y) => [x * M.w, y * M.h], aArchivoDe: (x, y) => [x / M.w, y / M.h] };
const cerca = (a, b, e = 0.02) => assert.ok(Math.abs(a - b) <= e, `${a} y ${b}`);

test('las fotos guardadas con cristal siguen siendo cristal, con su talla y su sitio', () => {
  assert.deepEqual(VIDRIOS.slice(0, 4), ['', 'acanalado', 'esmerilado', 'cristal']);
  const a = { ...AJUSTES, vidrio: 'cristal', corteVidrio: 'gema', centroVidrio: [0.3, 0.6], tamVidrio: 80, zonaVidrio: 'fondo' };
  assert.ok(esPrisma(a)); assert.ok(!vidrioConSujeto(a)); assert.ok(CORTES.every((c) => facetas(c).length));
  const rombo = asasDe(a, 'prisma', M, CTX).find((q) => q.tipo === 'rombo'); cerca(rombo.x, 450); cerca(rombo.y, 600);
});
test('solo pide separar al sujeto cuando hace falta', () => {
  const si = (a) => vidrioConSujeto({ ...AJUSTES, ...a });
  assert.ok(!si({})); assert.ok(si({ vidrio: 'acanalado', zonaVidrio: 'fondo' })); assert.ok(si({ vidrio: 'caleido', sujetoVidrio: true })); assert.ok(!si({ vidrio: 'acanalado', sujetoVidrio: true }));
  assert.ok(si({ arcoiris: 20, arcoDetras: true })); assert.ok(!si({ arcoDetras: true }));
});
test('cada prisma y cada arcoíris se pausan, se quitan y tienen nombre', () => {
  for (const v of PRISMAS) { assert.ok(NOMBRE_EFECTO.vidrio({ vidrio: v }), v); assert.equal(activos({ ...AJUSTES, vidrio: v, pausa: ['vidrio'] }).vidrio, ''); }
  for (const k of ['arcoiris', 'chispas']) { assert.ok(NOMBRE_EFECTO[k]()); assert.equal(activos({ ...AJUSTES, [k]: 50, pausa: [k] })[k], 0); }
  assert.deepEqual(Object.keys(NOMBRE_EFECTO).sort(), Object.keys(EFECTO_DE).sort());
});
test('todo lo que tiene ajustes de prisma se puede restablecer desde su apartado', () => {
  const campos = new Set(PESTANAS.efectos.filter((s) => s.sub === 'prisma').flatMap(camposDe));
  for (const k of Object.keys(AJUSTES).filter((q) => /Arco$|arcoiris|[cC]hispa|arcoVidrio|bordeVidrio|sujetoVidrio|transpVidrio|dosLados|arcoDetras|Prisma$/.test(q))) assert.ok(campos.has(k), k);
  assert.ok(SUBS.efectos.prisma.slice(1).some((k) => k.call?.(null, { vidrio: 'anillo' }))); assert.ok(!SUBS.efectos.vidrio[1]({ vidrio: 'anillo' }));
});
test('mover un asa deja el prisma donde se suelta', () => {
  for (const vidrio of PRISMAS) {
    const a = { ...AJUSTES, vidrio, tamVidrio: 40, giroVidrio: 20, arcoiris: 0 }, l = asasDe(a, 'prisma', M, CTX);
    for (const tipo of ['rombo', 'giro', 'cuadro']) {
      const q = l.find((z) => z.tipo === tipo); if (!q) continue;
      const nuevo = { ...a, ...q.mueve(q.x + 60, q.y + 45) }, r = asasDe(nuevo, 'prisma', M, CTX).find((z) => z.tipo === tipo);
      if (tipo === 'rombo') { cerca(r.x, q.x + 60, 1); cerca(r.y, q.y + 45, 1); }
      const igual = { ...a, ...q.mueve(q.x, q.y) }; cerca(igual.giroVidrio, 20, 1); cerca(igual.tamVidrio, 40, 1);
    }
  }
  for (const tipoArco of TIPOS_ARCO) { const a = { ...AJUSTES, arcoiris: 50, tipoArco, giroArco: -40, largoArco: 70 }, q = asasDe(a, 'prisma', M, CTX).find((z) => z.tipo === 'giro'), b = q.mueve(q.x, q.y); cerca(b.giroArco, -40, 1); cerca(b.largoArco, 70, 1); }
});
test('el caleidoscopio siempre acaba dentro de su centro', () => {
  for (const c of CORTES) {
    const { n, giro } = tallaCaleido(c);
    for (let i = 0; i < 400; i++) {
      let x = Math.cos(i) * (i / 100), y = Math.sin(i) * (i / 100), dentro = false;
      for (let k = 0; k < 8 && !dentro; k++) { let alto = -9, m = null; for (let j = 0; j < n; j++) { const t = (j * 2 * Math.PI) / n + giro, h = x * Math.cos(t) + y * Math.sin(t); if (h > alto) { alto = h; m = [Math.cos(t), Math.sin(t)]; } } if (alto <= MESA_CALEIDO) dentro = true; else { x -= 2 * (alto - MESA_CALEIDO) * m[0]; y -= 2 * (alto - MESA_CALEIDO) * m[1]; } }
      assert.ok(Math.hypot(x, y) < 1.5, `${c} ${i}`);
    }
  }
});
test('el motor solo lleva el código del efecto que se usa', () => {
  const s = (vidrio, arco) => cruda({ lente: false, vidrio, ojo: false, arco });
  assert.doesNotMatch(s(0, false), /espectro/); assert.match(s(0, true), /conArco\(x, px, paso\)/);
  for (let v = 3; v < VIDRIOS.length; v++) for (const arco of [false, true]) assert.equal(s(v, arco).match(/vec3 espectro\(/g).length, 1);
  assert.ok(TALLA.gema.n === 8);
});
