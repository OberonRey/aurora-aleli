import test from 'node:test'; import assert from 'node:assert/strict';
globalThis.window ??= globalThis; globalThis.addEventListener ??= () => {}; globalThis.document ??= { addEventListener() {} };
const { necesita } = await import('../src/mascaras.js'), { AJUSTES } = await import('../src/motor/ajustes.js'), { anadir, retocar } = await import('../src/motor/capas.js');
const q = (c) => necesita({ ...AJUSTES, ...c });
test('cada función pide los modelos que usa', () => {
  assert.deepEqual(q({}), []); assert.deepEqual(q({ exposicion: 1, vidrio: 'cristal' }), []);
  assert.deepEqual(q({ trazos: [{ z: 'sujeto', auto: 1, g: 0 }] }), ['sujeto'], 'detectar al sujeto'); assert.deepEqual(q({ trazos: [{ z: 'sujeto', o: [0.5, 0.5, 0] }] }), ['objeto']);
  assert.deepEqual(q({ zonas: [{ tipo: 'fondo' }] }), ['sujeto']); assert.deepEqual(q({ zonas: [{ tipo: 'cielo' }] }), ['distancia']); assert.deepEqual(q({ zonas: [{ tipo: 'cielo', oculta: true }] }), []);
  assert.deepEqual(q({ optica: 'moderna' }), ['distancia', 'sujeto']); assert.deepEqual(q({ vidrio: 'cristal', sujetoVidrio: true }), ['sujeto']);
  const b = anadir({ ...AJUSTES }); assert.deepEqual(necesita({ ...retocar(b, 1, { zona: 'fondo' }), contraste: 10 }), ['sujeto']);
});
const { enClaro, toca } = await import('../src/version.js');
test('el aviso de versión solo consulta si está activado, una vez al día', () => {
  const d = 864e5; assert.equal(toca({}, d * 9), false); assert.equal(toca({ buscarVersion: false }, d * 9), false); assert.equal(toca({ buscarVersion: true }, d * 9), true); assert.equal(toca({ buscarVersion: true, versionMirada: d * 9 - 1000 }, d * 9), false); assert.equal(toca({ buscarVersion: true, versionMirada: d * 99 }, d * 9), true, 'un reloj adelantado no lo apaga');
  assert.equal(enClaro('## Uno\r\n- **Dos** `x`\n- [Tres](https://a.b)'), 'Uno\n• Dos x\n• Tres');
});

test('reiluminar pide también el volumen, y antes que a la persona', () => {
  assert.deepEqual(q({ reluz: { luces: [] } }), ['distancia', 'forma', 'sujeto']);
  assert.ok(!q({ optica: 'moderna', desenfoque: 50 }).includes('forma'));
});
