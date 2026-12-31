// Medidas de libro, en puntos (72 por pulgada).
// Blurb: leídas de su calculadora oficial el 31-12-2026 (papel Standard). Lulu: de su guía de creación de PDF.
const mm = (v) => (v * 72) / 25.4;
const DURA = [[20, 33], [40, 33], [80, 41], [120, 41], [180, 54], [240, 66]], BLANDA = [[20, 4], [40, 9], [80, 13], [120, 22], [180, 31], [240, 40]];
const blurb = (nombre, w, h, frente, alto) => ({ imprenta: 'Blurb', nombre, w, h, sangre: 9, lomoSinSangre: true, seguro: 18, dentro: 36, minimo: 20, maximo: 240, web: 'blurb.com', tapas: { dura: { nombre: 'Tapa dura impresa', frente, alto, sangre: 22, lomos: DURA }, ...(w < 800 ? { blanda: { nombre: 'Tapa blanda', frente: w, alto: h, sangre: 9, lomos: BLANDA } } : {}) } });
const lulu = (nombre, w, h) => ({ imprenta: 'Lulu', nombre, w: w * 72, h: h * 72, sangre: 9, seguro: 36, dentro: 45, minimo: 32, maximo: 800, web: 'lulu.com', tapas: { blanda: { nombre: 'Tapa blanda', frente: w * 72, alto: h * 72, sangre: 9, lomo: (n) => (n / 444 + 0.06) * 72 } } });
export const FORMATOS_LIBRO = {
  'blurb-7x7': blurb('Cuadrado pequeño, 18 × 18 cm', 486, 477, 503, 505), 'blurb-8x10': blurb('Vertical, 20 × 25 cm', 576, 720, 594, 747), 'blurb-10x8': blurb('Apaisado, 25 × 20 cm', 684, 576, 703, 604), 'blurb-13x11': blurb('Apaisado grande, 33 × 28 cm', 900, 765, 918, 793), 'blurb-12x12': blurb('Cuadrado grande, 30 × 30 cm', 846, 846, 858, 874),
  'lulu-85x85': lulu('Cuadrado, 21,6 × 21,6 cm', 8.5, 8.5), 'lulu-11x85': lulu('Apaisado, 27,9 × 21,6 cm', 11, 8.5), 'lulu-85x11': lulu('Vertical, 21,6 × 27,9 cm', 8.5, 11),
  propio: { imprenta: 'Otra', nombre: 'Medidas propias', propio: true },
};
/** Formato listo para usar. `o` = { ancho, alto, sangre, lomo } en milímetros, para las medidas propias. */
export function formato(clave, o = {}) {
  const f = FORMATOS_LIBRO[clave] ?? FORMATOS_LIBRO['blurb-10x8']; if (!f.propio) return f; const w = mm(o.ancho || 280), h = mm(o.alto || 210), s = mm(o.sangre ?? 3);
  return { ...f, w, h, sangre: s, seguro: mm(8), dentro: mm(12), minimo: 2, maximo: 800, tapas: { blanda: { nombre: 'Tapa', frente: w, alto: h, sangre: s, lomo: () => mm(o.lomo || 5) } } };
}
/** Grosor del lomo en puntos. Entre dos medidas publicadas se interpola. */
export function lomo(tapa, n) { if (tapa.lomo) return tapa.lomo(n); const l = tapa.lomos; if (n <= l[0][0]) return l[0][1]; const i = l.findIndex(([p]) => p >= n); if (i < 0) return l.at(-1)[1]; const [a, x] = l[i - 1], [b, y] = l[i]; return x + ((y - x) * (n - a)) / (b - a); }
/** Página de interior: hoja del PDF y corte. `i` empieza en 0, y la primera página es de la derecha. */
export function hoja(f, i) { const s = f.sangre, der = i % 2 === 0, iz = f.lomoSinSangre && der ? 0 : s, de = f.lomoSinSangre && !der ? 0 : s; return { w: f.w + iz + de, h: f.h + 2 * s, corte: [iz, s, iz + f.w, s + f.h], der }; }
export function cubierta(f, clase, n) { const t = f.tapas[clase] ?? Object.values(f.tapas)[0], l = lomo(t, n), s = t.sangre; return { w: 2 * t.frente + l + 2 * s, h: t.alto + 2 * s, corte: [s, s, s + 2 * t.frente + l, s + t.alto], s, lomo: l, frente: t.frente, alto: t.alto }; }
