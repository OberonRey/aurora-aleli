// Lee un MP4 o MOV cuadro a cuadro con el descodificador de la tarjeta gráfica. Al guardar es mucho más rápido que buscar cada instante en un <video>.
const TROZO = 4 << 20, letras = (v, p) => String.fromCharCode(v.getUint8(p), v.getUint8(p + 1), v.getUint8(p + 2), v.getUint8(p + 3));
const hex = (n) => n.toString(16).toUpperCase().padStart(2, '0');

/** Cajas que hay entre `a` y `z`: { avc1: [[inicio, fin], …] }. */
function cajas(v, a, z) {
  const s = {}; while (a + 8 <= z) { let n = v.getUint32(a), c = 8; if (n === 1) { n = Number(v.getBigUint64(a + 8)); c = 16; } if (!n) n = z - a; if (n < c) break; (s[letras(v, a + 4)] ??= []).push([a + c, Math.min(z, a + n)]); a += n; } return s;
}
const baja = (v, r, ...ruta) => ruta.reduce((q, t) => q && cajas(v, ...q)[t]?.[0], r);
/** Nombre del códec H.265 según su configuración. */
function nombreHevc(d) {
  const p = d[1], compat = ((d[2] << 24) | (d[3] << 16) | (d[4] << 8) | d[5]) >>> 0; let r = 0; for (let i = 0; i < 32; i++) if (compat & (1 << i)) r |= 1 << (31 - i); const c = [...d.slice(6, 12)]; while (c.length && !c.at(-1)) c.pop();
  return [`hvc1.${['', 'A', 'B', 'C'][p >> 6]}${p & 31}`, (r >>> 0).toString(16).toUpperCase(), `${p & 32 ? 'H' : 'L'}${d[12]}`, ...c.map(hex)].join('.');
}
/** Índice de la pista de vídeo de un `moov`: códec, giro y, de cada cuadro, dónde está y cuándo se ve. */
export function indice(moov) {
  const v = new DataView(moov.buffer, moov.byteOffset, moov.byteLength), raiz = [0, moov.byteLength], en = baja(v, raiz, 'moov') ?? raiz;
  for (const trak of cajas(v, ...en).trak ?? []) {
    const hdlr = baja(v, trak, 'mdia', 'hdlr'); if (!hdlr || letras(v, hdlr[0] + 8) !== 'vide') continue;
    const [mdhd] = baja(v, trak, 'mdia', 'mdhd'), esc = v.getUint32(mdhd + (v.getUint8(mdhd) ? 20 : 12)), [tk] = baja(v, trak, 'tkhd'), m = tk + (v.getUint8(tk) ? 52 : 40), giro = Math.round(Math.atan2(v.getInt32(m + 4), v.getInt32(m)) / (Math.PI / 2));
    const tabla = cajas(v, ...baja(v, trak, 'mdia', 'minf', 'stbl')), lee = (t) => tabla[t]?.[0]?.[0] ?? null;
    // El montaje del archivo puede empezar un poco después del primer cuadro.
    let desde = 0; const elst = baja(v, trak, 'edts', 'elst'); if (elst) { const e = elst[0], n = v.getUint32(e + 4), larga = v.getUint8(e); for (let i = 0, p = e + 8; i < n; i++, p += larga ? 20 : 12) { const t = larga ? Number(v.getBigInt64(p + 8)) : v.getInt32(p + 4); if (t >= 0) { desde = t; break; } } }
    const sd = lee('stsd') + 8, tipo = letras(v, sd + 4), partes = cajas(v, sd + 86, sd + v.getUint32(sd)), c = partes.avcC?.[0] ?? partes.hvcC?.[0]; if (!c) throw new Error(`códec ${tipo}`);
    const datos = moov.slice(...c), codec = partes.avcC ? `avc1.${hex(datos[1])}${hex(datos[2])}${hex(datos[3])}` : nombreHevc(datos);
    const sz = lee('stsz'), fijo = v.getUint32(sz + 4), n = v.getUint32(sz + 8), largo = new Uint32Array(n), pos = new Float64Array(n), pts = new Float64Array(n), clave = new Uint8Array(n); for (let i = 0; i < n; i++) largo[i] = fijo || v.getUint32(sz + 12 + i * 4);
    const co = lee('stco'), co64 = lee('co64'), sc = lee('stsc'), nc = v.getUint32((co ?? co64) + 4), ns = v.getUint32(sc + 4); let k = 0;
    for (let t = 0, s = 0; t < nc && k < n; t++) { while (s + 1 < ns && v.getUint32(sc + 8 + (s + 1) * 12) <= t + 1) s++; let p = co != null ? v.getUint32(co + 8 + t * 4) : Number(v.getBigUint64(co64 + 8 + t * 8)); for (let j = v.getUint32(sc + 12 + s * 12); j > 0 && k < n; j--) { pos[k] = p; p += largo[k++]; } }
    const ts = lee('stts'), ct = lee('ctts'), ss = lee('stss'); k = 0; for (let i = 0, t = 0; i < v.getUint32(ts + 4); i++) for (let j = v.getUint32(ts + 8 + i * 8), d = v.getUint32(ts + 12 + i * 8); j > 0 && k < n; j--) { pts[k++] = t; t += d; }
    if (ct != null) { k = 0; for (let i = 0; i < v.getUint32(ct + 4); i++) for (let j = v.getUint32(ct + 8 + i * 8), d = v.getInt32(ct + 12 + i * 8); j > 0 && k < n; j--) pts[k++] += d; }
    for (let i = 0; i < n; i++) pts[i] = Math.round(((pts[i] - desde) / esc) * 1e6); if (ss == null) clave.fill(1); else for (let i = 0; i < v.getUint32(ss + 4); i++) clave[v.getUint32(ss + 8 + i * 4) - 1] = 1;
    return { codec, datos, giro: ((giro % 4) + 4) % 4, n, largo, pos, pts, clave, orden: Uint32Array.from(pts.keys()).sort((a, b) => pts[a] - pts[b]) };
  }
  throw new Error('sin pista de vídeo');
}

export class Lector {
  constructor(url) { this.url = url; this.trozo = { a: 0, d: new Uint8Array(0) }; this.cola = []; this.espera = null; this.lienzo = new OffscreenCanvas(2, 2); this.ve = NaN; }
  /** Falla si el archivo o su códec no se pueden leer así; entonces se usa un <video>. */
  static async abrir(url) { const l = new Lector(url); try { await l.#empieza(); return l; } catch (e) { l.cerrar(); throw e; } }
  async #empieza() {
    if (!('VideoDecoder' in window)) throw new Error('sin descodificador'); let p = 0, moov = null;
    for (let i = 0; i < 64 && !moov; i++) { const c = await this.#lee(p, 16), v = new DataView(c.buffer, c.byteOffset, 16), t = letras(v, 4); let n = v.getUint32(0); if (n === 1) n = Number(v.getBigUint64(8)); if (!/^[a-z0-9 ]{4}$/i.test(t) || n < 8 || n > 2 ** 46) throw new Error('no es un MP4'); if (t === 'moov') moov = await this.#lee(p, n); p += n; }
    if (!moov) throw new Error('sin índice'); this.i = indice(moov.slice()); this.conf = { codec: this.i.codec, description: this.i.datos, hardwareAcceleration: 'prefer-hardware' };
    if (!(await VideoDecoder.isConfigSupported(this.conf)).supported) { delete this.conf.hardwareAcceleration; if (!(await VideoDecoder.isConfigSupported(this.conf)).supported) throw new Error(`códec ${this.i.codec}`); }
  }
  async #lee(a, n) {
    const t = this.trozo; if (a >= t.a && a + n <= t.a + t.d.length) return t.d.subarray(a - t.a, a - t.a + n); const quiere = Math.max(n, n <= 16 ? 16 : TROZO), partes = []; let tiene = 0;
    while (tiene < n) { const r = await fetch(this.url, { headers: { Range: `bytes=${a + tiene}-${a + quiere - 1}` } }); if (r.status !== 206) throw new Error('no se puede leer por partes'); const d = new Uint8Array(await r.arrayBuffer()); if (!d.length) throw new Error('archivo incompleto'); partes.push(d); tiene += d.length; }
    const d = partes.length === 1 ? partes[0] : new Uint8Array(tiene); if (partes.length > 1) { let p = 0; for (const x of partes) { d.set(x, p); p += x.length; } } this.trozo = { a, d }; return d.subarray(0, n);
  }
  #reinicia(k) {
    for (const f of this.cola) f.close(); this.cola = []; if (this.d && this.d.state !== 'closed') this.d.close(); this.k = k; this.fin = false; this.mal = null;
    const d = (this.d = new VideoDecoder({ output: (f) => { if (d !== this.d || f.timestamp < this.quiere) f.close(); else this.cola.push(f); this.espera?.(); }, error: (e) => { if (d === this.d) this.mal = e; this.espera?.(); } })); d.configure(this.conf);
  }
  /** El cuadro que se ve en el segundo `t`, en un lienzo ya derecho. El lienzo se reutiliza. */
  async cuadro(t) {
    const { pts, orden, clave, n, pos, largo } = this.i, us = Math.round(t * 1e6) + 500; let a = 0, b = n - 1; while (a < b) { const m = (a + b + 1) >> 1; if (pts[orden[m]] <= us) a = m; else b = m - 1; } const q = orden[a], meta = pts[q]; if (this.ve === meta) return this.lienzo;
    let c = q; while (c > 0 && !clave[c]) c--; if (!this.d || this.d.state === 'closed' || meta < this.quiere || c > this.k || (this.fin && !this.cola.some((f) => f.timestamp >= meta))) this.#reinicia(c);
    this.quiere = meta; this.cola = this.cola.filter((f) => f.timestamp >= meta || f.close());
    while (!this.cola.length) {
      if (this.mal) throw this.mal; if (this.fin) throw new Error('el vídeo se corta');
      if (this.k < n) { while (this.k < n && this.d.decodeQueueSize < 6 && !this.cola.length) { const i = this.k++; this.d.decode(new EncodedVideoChunk({ type: clave[i] ? 'key' : 'delta', timestamp: pts[i], data: await this.#lee(pos[i], largo[i]) })); } if (!this.cola.length && !this.mal) await new Promise((r) => { const z = setTimeout(r, 60); this.espera = () => { clearTimeout(z); r(); }; }); this.espera = null; }
      else { this.fin = true; await this.d.flush(); }
    }
    const f = this.cola.shift(), g = this.i.giro, w = f.displayWidth, h = f.displayHeight, l = this.lienzo, [W, H] = g % 2 ? [h, w] : [w, h]; if (l.width !== W || l.height !== H) { l.width = W; l.height = H; }
    const x = l.getContext('2d', { alpha: false }); x.setTransform(1, 0, 0, 1, W / 2, H / 2); x.rotate((g * Math.PI) / 2); x.drawImage(f, -w / 2, -h / 2); f.close(); this.ve = meta; return l;
  }
  cerrar() { for (const f of this.cola) f.close(); this.cola = []; if (this.d && this.d.state !== 'closed') this.d.close(); this.d = null; }
}
