// Escribe un MP4 con vídeo H.264 y sonido AAC. El índice va delante para que se reproduzca al momento.
const u8 = (...v) => new Uint8Array(v), u16 = (v) => u8((v >> 8) & 255, v & 255), u32 = (v) => u8((v >>> 24) & 255, (v >>> 16) & 255, (v >>> 8) & 255, v & 255), letras = (s) => new TextEncoder().encode(s);
const une = (l) => { const o = new Uint8Array(l.reduce((s, x) => s + x.length, 0)); let p = 0; for (const x of l) { o.set(x, p); p += x.length; } return o; };
const caja = (tipo, ...d) => { const c = une(d); return une([u32(c.length + 8), letras(tipo), c]); }, llena = (tipo, version, marcas, ...d) => caja(tipo, u8(version, (marcas >> 16) & 255, (marcas >> 8) & 255, marcas & 255), ...d);
const tabla32 = (l) => { const o = new Uint8Array(l.length * 4), v = new DataView(o.buffer); l.forEach((x, i) => v.setUint32(i * 4, x)); return o; };
const MATRIZ = tabla32([0x10000, 0, 0, 0, 0x10000, 0, 0, 0, 0x40000000]);
/** Agrupa duraciones iguales seguidas, como pide el formato. */
const tramos = (l) => { const s = []; for (const v of l) { if (s.length && s.at(-1)[1] === v) s.at(-1)[0]++; else s.push([1, v]); } return s; };
const descriptor = (t, ...d) => { const c = une(d); return une([u8(t, 0x80, 0x80, 0x80 | (c.length >> 7), c.length & 127), c]); };

/**
 * `video`: { ancho, alto, fps, avcC, color, muestras: [{ d, clave }] }; `audio`: { hz, canales, asc, muestras: [{ d }], porMuestra } o null.
 * Devuelve la lista de trozos del archivo, listos para un Blob.
 */
export function crearMp4(video, audio) {
  const ESC = 90000, paso = Math.round(ESC / video.fps), durV = video.muestras.length * paso, durA = audio ? audio.muestras.length * audio.porMuestra : 0, mil = (d, e) => Math.round((d * 1000) / e), total = Math.max(mil(durV, ESC), audio ? mil(durA, audio.hz) : 0);
  // Los datos se intercalan por trozos de medio segundo.
  const orden = [], porV = Math.max(1, Math.round(video.fps / 2)), nT = Math.ceil(video.muestras.length / porV); let iA = 0;
  for (let k = 0; k < nT; k++) { const v = video.muestras.slice(k * porV, (k + 1) * porV); orden.push(['v', v]); if (audio) { const hasta = k === nT - 1 ? audio.muestras.length : Math.min(audio.muestras.length, Math.ceil(((k + 1) * 0.5 * audio.hz) / audio.porMuestra)); if (hasta > iA) orden.push(['a', audio.muestras.slice(iA, hasta)]); iA = hasta; } }
  const pista = (q, id, dur, medio, cabeza, nombre, entrada, esc, durM, stts, stss, pos) => {
    const g = orden.filter(([t]) => t === q).map(([, l]) => l), m = g.flat(), stsc = []; g.forEach((l, i) => { if (!stsc.length || stsc.at(-1)[1] !== l.length) stsc.push([i + 1, l.length, 1]); });
    return caja('trak', llena('tkhd', 0, 3, u32(0), u32(0), u32(id), u32(0), u32(dur), u32(0), u32(0), u16(0), u16(0), u16(q === 'a' ? 0x100 : 0), u16(0), MATRIZ, u32(q === 'v' ? video.ancho * 65536 : 0), u32(q === 'v' ? video.alto * 65536 : 0)),
      caja('mdia', llena('mdhd', 0, 0, u32(0), u32(0), u32(esc), u32(durM), u16(0x55c4), u16(0)), llena('hdlr', 0, 0, u32(0), letras(medio), u32(0), u32(0), u32(0), letras(nombre), u8(0)),
        caja('minf', cabeza, caja('dinf', llena('dref', 0, 0, u32(1), llena('url ', 0, 1))),
          caja('stbl', llena('stsd', 0, 0, u32(1), entrada), llena('stts', 0, 0, u32(stts.length), tabla32(stts.flat())), ...(stss ? [llena('stss', 0, 0, u32(stss.length), tabla32(stss))] : []), llena('stsc', 0, 0, u32(stsc.length), tabla32(stsc.flat())), llena('stsz', 0, 0, u32(0), u32(m.length), tabla32(m.map((x) => x.d.length))), llena('stco', 0, 0, u32(pos.length), tabla32(pos))))));
  };
  const c = video.color ?? [1, 1, 1, false], avc1 = caja('avc1', u32(0), u16(0), u16(1), u32(0), u32(0), u32(0), u32(0), u16(video.ancho), u16(video.alto), u32(0x480000), u32(0x480000), u32(0), u16(1), new Uint8Array(32), u16(24), u16(0xffff), caja('avcC', video.avcC), caja('colr', letras('nclx'), u16(c[0]), u16(c[1]), u16(c[2]), u8(c[3] ? 128 : 0)));
  const indice = (pv, pa) => caja('moov', llena('mvhd', 0, 0, u32(0), u32(0), u32(1000), u32(total), u32(0x10000), u16(0x100), u16(0), u32(0), u32(0), MATRIZ, new Uint8Array(24), u32(3)),
    pista('v', 1, mil(durV, ESC), 'vide', llena('vmhd', 0, 1, u32(0), u32(0)), 'Video', avc1, ESC, durV, tramos(video.muestras.map(() => paso)), video.muestras.flatMap((m, i) => (m.clave ? [i + 1] : [])), pv),
    ...(audio ? [pista('a', 2, mil(durA, audio.hz), 'soun', llena('smhd', 0, 0, u32(0)), 'Sonido', caja('mp4a', u32(0), u16(0), u16(1), u32(0), u32(0), u16(audio.canales), u16(16), u32(0), u32(audio.hz * 65536), llena('esds', 0, 0, descriptor(3, u16(2), u8(0), descriptor(4, u8(0x40, 0x15, 0, 0, 0), u32(256000), u32(192000), descriptor(5, audio.asc)), descriptor(6, u8(2))))), audio.hz, durA, tramos(audio.muestras.map(() => audio.porMuestra)), null, pa)] : []));
  const ftyp = caja('ftyp', letras('isom'), u32(512), letras('isomiso2avc1mp41')), cuenta = (t) => orden.filter(([q]) => q === t).length, largo = indice(Array(cuenta('v')).fill(0), Array(cuenta('a')).fill(0)).length;
  let p = ftyp.length + largo + 8, datos = 0; const pos = { v: [], a: [] }; for (const [t, l] of orden) { pos[t].push(p); for (const m of l) { p += m.d.length; datos += m.d.length; } }
  if (p > 0xffffffff) throw new Error('El vídeo es demasiado grande.'); return [ftyp, indice(pos.v, pos.a), u32(datos + 8), letras('mdat'), ...orden.flatMap(([, l]) => l.map((m) => m.d))];
}
