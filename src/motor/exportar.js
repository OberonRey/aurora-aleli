/** JPG o PNG de 8 bits a resolución completa. */
async function mapa(motor, ajustes, tipo, avance) {
  const { w, h } = motor.foto;
  const lienzo = new OffscreenCanvas(w, h);
  const ctx = lienzo.getContext('2d', { alpha: false });
  if (!ctx) throw new Error('No hay memoria suficiente para exportar esta foto.');
  let hechos = 0;
  for await (const b of motor.exportar(ajustes, 8)) {
    ctx.putImageData(new ImageData(b.datos, b.w, b.h), b.x, b.y);
    avance((hechos += b.w * b.h) / (w * h));
  }
  return lienzo.convertToBlob({ type: tipo, quality: 0.96 });
}

/** Cabecera de un TIFF RGB de 16 bits sin comprimir, en una sola tira. */
export function cabeceraTiff(w, h) {
  const campos = [
    [256, 4, 1, w], [257, 4, 1, h], [258, 3, 3, 0], [259, 3, 1, 1], [262, 3, 1, 2],
    [273, 4, 1, 0], [277, 3, 1, 3], [278, 4, 1, h], [279, 4, 1, w * h * 6],
    [282, 5, 1, 0], [283, 5, 1, 0], [284, 3, 1, 1], [296, 3, 1, 2],
  ];
  const ifd = 8, extra = ifd + 2 + campos.length * 12 + 4;
  const bitsEn = extra, resEn = extra + 6, datosEn = resEn + 8;
  const v = new DataView(new ArrayBuffer(datosEn));
  v.setUint16(0, 0x4949, true); v.setUint16(2, 42, true); v.setUint32(4, ifd, true);
  v.setUint16(ifd, campos.length, true);
  campos.forEach(([marca, tipo, n, valor], i) => {
    const o = ifd + 2 + i * 12;
    if (marca === 258) valor = bitsEn;
    if (marca === 273) valor = datosEn;
    if (marca === 282 || marca === 283) valor = resEn;
    v.setUint16(o, marca, true); v.setUint16(o + 2, tipo, true); v.setUint32(o + 4, n, true);
    if (tipo === 3 && n === 1) v.setUint16(o + 8, valor, true); else v.setUint32(o + 8, valor, true);
  });
  for (let i = 0; i < 3; i++) v.setUint16(bitsEn + i * 2, 16, true);
  v.setUint32(resEn, 300, true); v.setUint32(resEn + 4, 1, true);
  return v.buffer;
}

async function tiff(motor, ajustes, avance) {
  const { w, h } = motor.foto;
  const pix = new Uint16Array(w * h * 3);
  let hechos = 0;
  for await (const b of motor.exportar(ajustes, 16)) {
    for (let y = 0; y < b.h; y++) {
      let o = ((b.y + y) * w + b.x) * 3, i = y * b.w * 4;
      for (let x = 0; x < b.w; x++, i += 4) {
        pix[o++] = b.datos[i] * 65535 + 0.5;
        pix[o++] = b.datos[i + 1] * 65535 + 0.5;
        pix[o++] = b.datos[i + 2] * 65535 + 0.5;
      }
    }
    avance((hechos += b.w * b.h) / (w * h));
  }
  return new Blob([cabeceraTiff(w, h), pix], { type: 'image/tiff' });
}

export const FORMATOS = {
  jpg: { nombre: 'JPG', detalle: 'Para compartir', hacer: (m, a, f) => mapa(m, a, 'image/jpeg', f) },
  png: { nombre: 'PNG', detalle: '8 bits, sin pérdida', hacer: (m, a, f) => mapa(m, a, 'image/png', f) },
  tif: { nombre: 'TIFF', detalle: '16 bits, para seguir editando', hacer: tiff },
};
