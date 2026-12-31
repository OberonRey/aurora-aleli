import test from 'node:test';
import assert from 'node:assert/strict';
import { crearMp4 } from '../src/video/mp4.js';
import { alPulso, golpes } from '../src/video/sonido.js';
import { CORTES, MOVIMIENTOS } from '../src/video/cortes.js';
import { hueco } from '../src/video/hueco.js';
import { PLANTILLAS, animar, pintarCuadro, tiempos, vecinos } from '../src/video/plantillas.js';

const leer = (u, a = 0, z = u.length, r = {}, ruta = '') => { const v = new DataView(u.buffer); while (a < z) { const l = v.getUint32(a), t = String.fromCharCode(...u.slice(a + 4, a + 8)), k = `${ruta}/${t}`; (r[k] ??= []).push([a + 8, a + l]); if (['moov', 'trak', 'mdia', 'minf', 'stbl', 'dinf'].includes(t)) leer(u, a + 8, a + l, r, k); a += l; } assert.equal(a, z); return r; };
test('el MP4 es coherente: cada muestra está donde dice el índice', async () => {
  const m = (n, k) => Array.from({ length: n }, (_, i) => ({ d: new Uint8Array(5 + ((i * 7) % 11)).fill((i + k) % 251), clave: i % 30 === 0 })), V = m(75, 1), A = m(118, 100), u = new Uint8Array(await new Blob(crearMp4({ ancho: 1080, alto: 1920, fps: 30, avcC: new Uint8Array(8), muestras: V }, { hz: 48000, canales: 2, asc: new Uint8Array([17, 144]), porMuestra: 1024, muestras: A })).arrayBuffer()), c = leer(u), v = new DataView(u.buffer), b = '/moov/trak/mdia/minf/stbl';
  [V, A].forEach((l, q) => {
    const stco = c[`${b}/stco`][q][0], stsc = c[`${b}/stsc`][q][0], stsz = c[`${b}/stsz`][q][0], T = v.getUint32(stco + 4), pos = Array.from({ length: T }, (_, i) => v.getUint32(stco + 8 + i * 4)), S = Array.from({ length: v.getUint32(stsc + 4) }, (_, i) => [v.getUint32(stsc + 8 + i * 12), v.getUint32(stsc + 12 + i * 12)]); assert.equal(v.getUint32(stsz + 8), l.length); let k = 0;
    pos.forEach((p, i) => { const n = S.filter((s) => s[0] <= i + 1).at(-1)[1]; for (let j = 0; j < n; j++) { const t = v.getUint32(stsz + 12 + k * 4); assert.deepEqual(u.slice(p, p + t), l[k].d); p += t; k++; } }); assert.equal(k, l.length);
  }); assert.equal(v.getUint32(c[`${b}/stss`][0][0] + 4), 3); assert.equal(v.getUint32(c['/moov/mvhd'][0][0] + 16), 2517);
});
test('encuentra el pulso de una canción y las fotos cambian en él', () => {
  const hz = 24000, x = new Float32Array(hz * 14), per = 60 / 112; for (let b = 0; b * per < 14; b++) { const p = Math.round((0.2 + b * per) * hz); for (let i = 0; i < 3000 && p + i < x.length; i++) x[p + i] += Math.sin(i * 0.02) * Math.exp(-i / 700); } for (let i = 0; i < x.length; i++) x[i] += 0.04 * Math.sin(i * 0.11);
  const g = golpes(x, hz); assert.ok(g.length > 20); const d = g.slice(3, 20).map((t) => { const r = (t - 0.2) / per; return Math.abs(r - Math.round(r)) * per; }); assert.ok(Math.max(...d) < 0.04, `desvío ${Math.max(...d)}`); const q = alPulso([1, 1, 1, 0.5, 2], g); let t = 0; for (const v of q) { t += v; const r = (t - 0.2) / per; assert.ok(Math.abs(r - Math.round(r)) * per < 0.05 && v >= 0.25); }
});
test('todas las plantillas pintan cualquier instante solo con los clips que anuncian', () => {
  const nada = () => {}, falso = new Proxy({}, { get: (o, k) => (k in o ? o[k] : k === 'getTransform' ? () => ({ a: 1, b: 0 }) : /^create/.test(k) ? () => ({ addColorStop(p) { assert.ok(p >= 0 && p <= 1); } }) : k === 'measureText' ? () => ({ width: 10 }) : k === 'drawImage' ? (im, ...v) => { assert.ok(v.every(Number.isFinite), `coordenadas ${v}`); assert.ok(v[2] > 0 && v[3] > 0); } : nada), set: (o, k, v) => { o[k] = v; return true; } });
  globalThis.OffscreenCanvas ??= class { constructor(w, h) { this.width = w; this.height = h; } getContext() { return falso; } };
  const CS = Object.keys(CORTES); for (const mezcla of [false, true]) for (const [id, p] of Object.entries(PLANTILLAS)) for (const n of [1, 2, 9]) for (const [W, H] of [[108, 192], [192, 108], [100, 100]]) { const V = { plantilla: id, e: { fondo: '#ffffff' }, fundido: 0.6, clips: Array.from({ length: n }, (_, j) => ({ dur: p.dur, corte: mezcla ? CS[(j * 5) % CS.length] : undefined, mov: mezcla ? MOVIMIENTOS[j % 8][0] : undefined })) }, { S, total } = tiempos(V.clips); for (let t = 0; t <= total; t += total / 60) { let i = S.findIndex((s, j) => t >= s && t < s + V.clips[j].dur); if (i < 0) i = n - 1; const ok = vecinos(p, i, n); pintarCuadro(falso, V, t, W, H, { clip: (j) => { assert.ok(ok.includes(j), `${id}: pide ${j} estando en ${i}`); return { im: { width: 300, height: 200 }, f: j % 3 === 1 && mezcla ? { entera: '#000' } : {} }; }, sil: () => ({ solo: { width: 300, height: 200 }, borde: { width: 300, height: 200 } }) }); } }
});
test('los textos entran y salen a su hora', () => { const x = { de: 1, a: 3, anima: 'sube' }; assert.equal(animar(x, 0.9), null); assert.equal(animar(x, 3.1), null); assert.ok(animar(x, 2).alfa === 1 && Math.abs(animar(x, 2).dy) < 1e-9 && animar(x, 1.05).alfa < 0.2); });
test('la foto pequeña evita la piel y los detalles', () => {
  const w = 60, h = 100, d = new Uint8ClampedArray(w * h * 4); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = (y * w + x) * 4, cara = Math.hypot(x - 16, y - 28) < 17, ropa = y > 55 && (x * 7 + y * 13) % 5 < 2; d.set(cara ? [205, 150, 125, 255] : ropa ? [30, 60, 160, 255] : [120, 140, 120, 255], i); }
  const [x, y] = hueco(d, w, h); assert.ok(x * w > 30 && (y + 0.24) * h < 58, `${x},${y}`); assert.ok(x >= 0 && x + 0.24 <= 1 && y + 0.24 <= 1);
});
test('Alejar salta al empezar, frena y deja la foto anterior quieta y pequeña', () => {
  const cajas = []; const c = new Proxy({}, { get: (o, k) => (k in o ? o[k] : k === 'getTransform' ? () => ({ a: 1 }) : k === 'drawImage' ? (im, ...v) => cajas.push(im.cual ? v : v) : () => {}), set: (o, k, v) => { o[k] = v; return true; } });
  const ancho = (local, aj) => { let w; const W = 1000, H = 750; CORTES.alejar.pinta(c, { W, H, i: 1, local, tr: 0.9, p: Math.min(1, local / 0.9), aj: { recuadro: 17, saltos: 10, temblor: 0, frena: true, quieto: false, ...aj }, sitio: () => [0.1, 0.1], B: () => {}, A: (x, y, a) => { w = a / W; } }); return w; };
  assert.ok(ancho(0) < 0.8 && ancho(0) > 0.6, `primer salto ${ancho(0)}`); assert.equal(ancho(0.02), ancho(0.09)); assert.ok(ancho(0.11) < ancho(0.09)); assert.ok(Math.abs(ancho(1) - 0.17) < 1e-9); const a = ancho(0) - ancho(0.1), b = ancho(0.6) - ancho(0.7); assert.ok(a > b * 2, 'frena'); assert.notEqual(ancho(0.02, { saltos: 30 }), ancho(0.09, { saltos: 30 }));
});
