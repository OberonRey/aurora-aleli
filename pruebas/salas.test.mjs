import test from 'node:test';
import assert from 'node:assert/strict';
import { crearPdf } from '../src/pdf.js';
import { cubierta, formato, hoja } from '../src/imprentas.js';
import { directorios, conExif } from '../src/motor/exif.js';
import { cabeceraTiff } from '../src/motor/exportar.js';

test('las medidas coinciden con la calculadora de Blurb', () => {
  const f = formato('blurb-10x8'); assert.deepEqual([hoja(f, 0).w, hoja(f, 0).h], [693, 594]); assert.deepEqual(hoja(f, 0).corte, [0, 9, 684, 585]); assert.deepEqual(hoja(f, 1).corte, [9, 9, 693, 585]);
  for (const [k, n, c, w, h] of [['blurb-10x8', 40, 'dura', 1483, 648], ['blurb-10x8', 120, 'dura', 1491, 648], ['blurb-10x8', 240, 'dura', 1516, 648], ['blurb-10x8', 40, 'blanda', 1395, 594], ['blurb-10x8', 120, 'blanda', 1408, 594], ['blurb-10x8', 20, 'blanda', 1390, 594], ['blurb-10x8', 240, 'blanda', 1426, 594], ['blurb-7x7', 40, 'blanda', 999, 495], ['blurb-8x10', 40, 'blanda', 1179, 738], ['blurb-7x7', 120, 'dura', 1091, 549], ['blurb-8x10', 40, 'dura', 1265, 791], ['blurb-13x11', 120, 'dura', 1921, 837], ['blurb-12x12', 40, 'dura', 1793, 918]]) { const q = cubierta(formato(k), c, n); assert.deepEqual([q.w, q.h], [w, h], `${k} ${n}`); }
});
test('Lulu: 0,125 pulgadas por lado y lomo según su fórmula', () => { const f = formato('lulu-85x11'), h = hoja(f, 0); assert.deepEqual([h.w / 72, h.h / 72], [8.75, 11.25]); assert.ok(Math.abs(cubierta(f, 'blanda', 100).lomo / 72 - (100 / 444 + 0.06)) < 1e-9); });
test('el PDF tiene tabla de posiciones correcta y cajas de corte', async () => {
  const jpg = new Uint8Array([255, 216, 255, 217]), h = hoja(formato('blurb-10x8'), 0), b = crearPdf([{ ...h, jpg, pw: 1, ph: 1 }, { ...hoja(formato('blurb-10x8'), 1), jpg, pw: 1, ph: 1 }], { icc: new Uint8Array(20), titulo: 'Año' }), s = new TextDecoder('latin1').decode(await b.arrayBuffer());
  const x = +s.match(/startxref\n(\d+)/)[1]; assert.equal(s.slice(x, x + 4), 'xref'); [...s.slice(x).matchAll(/^(\d{10}) 00000 n/gm)].forEach((m, i) => assert.ok(s.slice(+m[1]).startsWith(`${i + 1} 0 obj`), `objeto ${i + 1}`)); assert.match(s, /TrimBox \[0 9 684 585\]/); assert.match(s, /TrimBox \[9 9 693 585\]/);
});
const leer = (u) => { const v = new DataView(u.buffer, u.byteOffset); const ifd = (o) => Object.fromEntries(Array.from({ length: v.getUint16(o, true) }, (_, i) => { const p = o + 2 + i * 12, t = v.getUint16(p + 2, true), n = v.getUint32(p + 4, true), q = v.getUint32(p + 8, true); return [v.getUint16(p, true), t === 2 ? new TextDecoder().decode(u.subarray(n > 4 ? q : p + 8, (n > 4 ? q : p + 8) + n - 1)) : t === 5 ? [v.getUint32(q, true), v.getUint32(q + 4, true)] : t === 3 && n === 1 ? v.getUint16(p + 8, true) : q]; })); return ifd; };
test('los datos de cámara se escriben bien y sin ubicación', async () => {
  const m = { marca: 'Canon', modelo: 'EOS R6', objetivo: 'RF 50', iso: 400, obturacion: 1 / 250, apertura: 1.8, focal: 50, fecha: '2026-05-04T18:22:00' }, ifd = leer(directorios(m).bytes), a = ifd(8), e = ifd(a[0x8769]);
  assert.equal(a[0x010f], 'Canon'); assert.equal(e[0x9003], '2026:05:04 18:22:00'); assert.deepEqual(e[0x829a], [1, 250]); assert.deepEqual(e[0x829d], [18, 10]); assert.equal(e[0x8827], 400); assert.equal(a[0x8825], undefined);
  const j = await conExif(new Blob([new Uint8Array([255, 216, 255, 219])]), m); const u = new Uint8Array(await j.arrayBuffer()); assert.deepEqual([...u.slice(0, 4)], [255, 216, 255, 225]);
});
test('el TIFF apunta a sus píxeles y conserva perfil y cámara', () => { const c = cabeceraTiff(100, 50, { marca: 'Sony' }, new Uint8Array(300)), a = leer(c)(8); assert.equal(a[273], c.length); assert.equal(a[279], 100 * 50 * 6); assert.equal(a[271], 'Sony'); assert.ok(a[34675] > 0); assert.equal(leer(cabeceraTiff(10, 10))(8)[256], 10); });
