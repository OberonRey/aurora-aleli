import test from 'node:test'; import assert from 'node:assert/strict';
import { nombrar, PATRON } from '../src/nombres.js'; import { encajarMarca } from '../src/marca-agua.js';
import { conDatosWebp, conPerfilJpg, conPerfilPng } from '../src/motor/exif.js'; import { PERFILES } from '../src/motor/perfiles.js'; import { inflateSync } from 'node:zlib';
const d = { original: 'DSC1', pelicula: 'Portra 400', fecha: '2026-05-14T10:00:00', numero: 7, total: 20, autor: 'Ana' };
test('el nombre sale del patrón y una clave vacía se lleva su separador', () => {
  assert.equal(nombrar(PATRON, d), 'DSC1 - Portra 400'); assert.equal(nombrar(PATRON, { ...d, pelicula: '' }), 'DSC1'); assert.equal(nombrar('{fecha}_{número}', d), '2026-05-14_007'); assert.equal(nombrar('{fecha}_{original}', { ...d, fecha: '' }), 'DSC1');
  assert.equal(nombrar('Boda {autoría} {número}', { ...d, total: 12000 }), 'Boda Ana 00007'); assert.equal(nombrar('a/b:{original}?', d), 'a-b-DSC1'); assert.equal(nombrar('', d), 'DSC1 - Portra 400'); assert.equal(nombrar('  ', { original: 'x' }), 'x');
});
test('la marca de agua cabe siempre y respeta su esquina', () => {
  for (const sitio of ['ai', 'cc', 'bd']) for (const [W, H, r] of [[3000, 2000, 5], [2000, 3000, 0.3], [1000, 200, 1]]) { const q = encajarMarca(W, H, r, { tam: 60, sitio }); assert.ok(q.x >= 0 && q.y >= 0 && q.x + q.w <= W + 1e-6 && q.y + q.h <= H + 1e-6); assert.ok(Math.abs(q.w / q.h - r) < 1e-6); }
});
test('cada perfil deja el blanco en blanco', () => { for (const p of Object.values(PERFILES)) if (p.m) for (let i = 0; i < 3; i++) assert.ok(Math.abs(p.m[i * 3] + p.m[i * 3 + 1] + p.m[i * 3 + 2] - 1) < 2e-5); });
const u32 = (b, o) => new DataView(b.buffer, b.byteOffset).getUint32(o);
test('el perfil de color entra entero en JPG, PNG y WebP', async () => {
  const icc = Uint8Array.from({ length: 70000 }, (_, i) => (i * 7) & 255);
  const viejo = new TextEncoder().encode('ICC_PROFILE\0\x01\x01viejo'), j = new Uint8Array(await (await conPerfilJpg(new Blob([new Uint8Array([0xff, 0xd8, 0xff, 0xe2, 0, viejo.length + 2]), viejo, new Uint8Array([0xff, 0xd9])]), icc)).arrayBuffer()); let o = 2; const l = []; while (j[o + 1] === 0xe2) { const n = (j[o + 2] << 8) | j[o + 3]; l.push(...j.subarray(o + 18, o + 2 + n)); o += 2 + n; } assert.deepEqual(Uint8Array.from(l), icc); assert.equal(j[o + 1], 0xd9);
  const t = (n, x) => { const c = new Uint8Array(12 + x.length); new DataView(c.buffer).setUint32(0, x.length); for (let i = 0; i < 4; i++) c[4 + i] = n.charCodeAt(i); c.set(x, 8); return c; }, p = new Blob([new Uint8Array(33), t('sRGB', new Uint8Array(1)), t('pHYs', new Uint8Array(9)), t('IDAT', new Uint8Array(4))]);
  const q = new Uint8Array(await (await conPerfilPng(p, icc)).arrayBuffer()), n = u32(q, 33); assert.equal(String.fromCharCode(...q.subarray(37, 41)), 'iCCP'); assert.deepEqual(new Uint8Array(inflateSync(q.subarray(41 + 5, 41 + n))), icc); const s = String.fromCharCode(...q.subarray(45 + n)); assert.ok(!s.includes('sRGB') && s.includes('pHYs') && s.includes('IDAT'));
  const w = new Uint8Array(12 + 8 + 4); w.set(new TextEncoder().encode('RIFF')); w.set(new TextEncoder().encode('WEBPVP8 '), 8); w[16] = 4;
  const v = new Uint8Array(await (await conDatosWebp(new Blob([w]), 300, 200, icc.subarray(0, 501), { autor: 'Ana' })).arrayBuffer()), e = new DataView(v.buffer); assert.equal(e.getUint32(4, true), v.length - 8); const ids = []; for (let k = 12; k < v.length;) { ids.push(String.fromCharCode(...v.subarray(k, k + 4))); const z = e.getUint32(k + 4, true); k += 8 + z + (z & 1); } assert.deepEqual(ids, ['VP8X', 'ICCP', 'VP8 ', 'EXIF', 'XMP ']); assert.equal(v[20], 0x2c); assert.equal(v[24] | (v[25] << 8), 299);
});
