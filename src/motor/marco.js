// Medidas de los marcos. Las proporciones salen de los formatos físicos, en milímetros.
export const MARCOS = {
  '': { nombre: 'Sin marco' },
  escaneo: { nombre: 'Borde de escaneo', corto: 'Escaneo', nota: 'El filo irregular del portanegativos' },
  tira: { nombre: 'Tira de 35 mm', corto: '35 mm', nota: 'Con perforaciones y rótulos de la película' },
  medio: { nombre: 'Formato medio', corto: 'Medio', nota: 'Rollo de 120, con flechas y número' },
  cuadrada: { nombre: 'Instantánea cuadrada', corto: 'Cuadrada', nota: '79 × 79 mm en 88 × 107', foto: [79, 79], total: [88, 107], arriba: 6.5, instantanea: true },
  mini: { nombre: 'Instantánea mini', corto: 'Mini', nota: '46 × 62 mm en 54 × 86', foto: [46, 62], total: [54, 86], arriba: 7, instantanea: true },
  ancha: { nombre: 'Instantánea ancha', corto: 'Ancha', nota: '99 × 62 mm en 108 × 86', foto: [99, 62], total: [108, 86], arriba: 7, instantanea: true },
  blanco: { nombre: 'Paspartú blanco', corto: 'Blanco' },
  negro: { nombre: 'Paspartú negro', corto: 'Negro' },
  sello: { nombre: 'Sello', nota: 'Borde dentado, listo para recortar' },
  sellos: { nombre: 'Sellos recortados', corto: 'Sellos', nota: 'Uno o varios sellos cortados de la foto, sobre papel' },
};
/** Foto de w × h dentro de su marco: { W, H, x, y }. */
export function medidas(marco, w, h, grosor = 100) {
  const m = MARCOS[marco], c = Math.min(w, h), l = Math.max(w, h), g = grosor / 100;
  const r = (x, y, dx = x, dy = y) => ({ W: Math.round(w + x + dx), H: Math.round(h + y + dy), x: Math.round(x), y: Math.round(y) });
  if (m?.instantanea) {
    const k = w / m.foto[0], lado = ((m.total[0] - m.foto[0]) / 2) * k;
    return r(lado, m.arriba * k, lado, (m.total[1] - m.foto[1] - m.arriba) * k);
  }
  if (marco === 'escaneo') return r(c * 0.032 * g, c * 0.032 * g);
  if (marco === 'tira') { const k = c / 24, a = 5.5 * k, b = 1.6 * k; return w >= h ? r(b, a) : r(a, b); }
  if (marco === 'medio') { const a = c * 0.075; return w >= h ? r(c * 0.03, a) : r(a, c * 0.03); }
  if (marco === 'blanco' || marco === 'negro') return r(l * 0.055 * g, l * 0.055 * g);
  if (marco === 'sello') return r(c * 0.075 * g, c * 0.075 * g);
  return r(0, 0);
}
