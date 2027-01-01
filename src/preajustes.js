// Preajustes: revelados completos con un toque. Los de fábrica, los guardados por quien usa la app y los importados.
import { AJUSTES } from './motor/motor.js';
import { listar as capasDe } from './motor/capas.js';
import * as almacen from './almacen.js';

/** Lo que pertenece a cada foto y un preajuste no toca. */
const DE_LA_FOTO = ['capas', 'capa', 'exposicion', 'temperatura', 'tinte', 'ruidoLuz', 'ruidoColor', 'ruidoIA', 'ruidoMedio', 'giro', 'voltear', 'angulo', 'perspV', 'perspH', 'aspecto', 'recorte', 'proporcion', 'lente', 'distorsion', 'aberracion', 'vinLente', 'caras', 'trazos', 'zonas', 'manchas', 'pielRef', 'textos', 'rotulo', 'foco', 'piel', 'ojos', 'cejas', 'labios', 'colorLabios', 'reluz', 'centroLente', 'centroVidrio', 'centroArco', 'pausa'];
const LUZ = ['exposicion', 'temperatura', 'tinte'];
export const LOOK = Object.keys(AJUSTES).filter((k) => !DE_LA_FOTO.includes(k));
/** Ajustes de la foto con el aspecto del preajuste. */
export const vestir = (a, p) => ({ ...a, ...Object.fromEntries(LOOK.map((k) => [k, AJUSTES[k]])), ...p.a });
/** El aspecto de unos ajustes, sin lo que es propio de la foto. */
export const aspecto = (a, conLuz) => Object.fromEntries(Object.entries(almacen.resumir(a)).filter(([k]) => LOOK.includes(k) || (conLuz && LUZ.includes(k))));

export const FABRICA = [
  { id: 'f-sobremesa', nombre: 'Sobremesa', a: { pelicula: 'jara', contraste: -8, halo: 130, copia: 0.15, ruedas: { s: [0, 0, 0], m: [0.03, 0.03, 0], a: [0.05, 0.05, 0] } } },
  { id: 'f-boda', nombre: 'Lino', a: { pelicula: 'jara', luces: -22, sombras: 20, copia: 0.25, grano: 70, saturacion: -8, niebla: 8 } },
  { id: 'f-verano', nombre: 'Azotea', a: { pelicula: 'trigo', saturacion: 10, halo: 170, vineta: -12, fuga: 22, tipoFuga: 'borde' } },
  { id: 'f-verbena', nombre: 'Verbena', a: { pelicula: 'neon', halo: 210, estrella: 26, puntas: 6, niebla: 16, contraste: 8 } },
  { id: 'f-cine', nombre: 'Doble sesión', a: { pelicula: 'neon', contraste: 6, saturacion: -6, ruedas: { s: [-0.10, -0.08, 0], m: [0, 0, 0], a: [0.10, 0.07, 0] }, vineta: -16 } },
  { id: 'f-bosque', nombre: 'Umbría', a: { pelicula: 'menta', saturacion: -14, sombras: -10, contraste: 8, ruedas: { s: [-0.06, 0.02, 0], m: [0, 0, 0], a: [0.02, 0.03, 0] } } },
  { id: 'f-costa', nombre: 'Marea', a: { pelicula: 'cobalto', luces: -12, contraste: 6, halo: 80 } },
  { id: 'f-diapo', nombre: 'Proyector', a: { pelicula: 'selva', copia: 0.3, vineta: -20, grano: 90 } },
  { id: 'f-archivo', nombre: 'Hemeroteca', a: { pelicula: 'archivo', preexp: 18, tonoPre: 'calido', grano: 130, contraste: -6 } },
  { id: 'f-polvo', nombre: 'Polvo', a: { pelicula: 'feria', preexp: 34, tonoPre: 'calido', saturacion: -26, contraste: -16, grano: 150 } },
  { id: 'f-grafito', nombre: 'Contraluz', a: { pelicula: 'grafito', contraste: 22, grano: 140, vineta: -18 } },
  { id: 'f-niebla', nombre: 'Vaho', a: { pelicula: 'niebla', niebla: 34, contraste: -10, copia: 0.2 } },
  { id: 'f-cinta', nombre: 'Cinta', a: { pelicula: 'trigo', efecto: 'super8', fuerzaEfecto: 70 } },
];
export const listar = async () => { const p = await almacen.cargar('preajustes', []); return [...FABRICA, ...p]; };
export async function anadir(p) { const l = await almacen.cargar('preajustes', []); const q = { id: `m-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`, ...p }; l.push(q); almacen.guardar('preajustes'); return q; }
export async function borrar(id) { const l = await almacen.cargar('preajustes', []), i = l.findIndex((p) => p.id === id); if (i >= 0) l.splice(i, 1); almacen.guardar('preajustes'); }

// ---- Tablas .cube ----
export { leerCube } from './cube.js';
const a64 = (u) => { const b = new Uint8Array(u.buffer, u.byteOffset, u.byteLength); let s = ''; for (let i = 0; i < b.length; i += 32768) s += String.fromCharCode(...b.subarray(i, i + 32768)); return btoa(s); };
const de64 = (t) => new Uint16Array(Uint8Array.from(atob(t), (c) => c.charCodeAt(0)).buffer);
export async function guardarLut(id, { n, d }) { const l = await almacen.cargar('luts', {}); l[id] = { n, d: a64(d) }; almacen.guardar('luts'); }
/** Pone en el motor la tabla que necesiten estos ajustes. */
export async function tenerLut(motor, a) { let si = false; for (const c of capasDe(a)) si = (await tenerUna(motor, c.a)) || si; return si; }
async function tenerUna(motor, a) {
  if (!a.lut || motor.luts.has(a.lut)) return false; const q = (await almacen.cargar('luts', {}))[a.lut]; if (!q) return false; motor.ponerLut(a.lut, q.n, de64(q.d)); return true;
}

// ---- Preajustes .xmp ----
/** Traduce lo que tiene equivalente. El resto se ignora: no hay dos programas que revelen igual. */
export function leerXmp(texto) {
  const x = new DOMParser().parseFromString(texto, 'application/xml'); if (x.querySelector('parsererror')) throw new Error('El archivo .xmp está dañado.');
  const D = [...x.getElementsByTagNameNS('*', 'Description')][0]; if (!D) throw new Error('El archivo .xmp no contiene un preajuste.');
  const v = {}; for (const e of D.attributes) v[e.localName] = e.value; for (const e of D.children) if (!e.children.length) v[e.localName] = e.textContent;
  const n = (k, d = 0) => (Number.isFinite(parseFloat(v[k])) ? parseFloat(v[k]) : d), lim = (q, a = -100, b = 100) => Math.round(Math.min(b, Math.max(a, q)));
  if (!Object.keys(v).some((k) => /2012$|^Exposure|^Saturation|^ToneCurve|^Hue/.test(k))) throw new Error('El archivo .xmp no contiene ajustes de color.');
  const curva = (k) => { const l = [...(D.getElementsByTagNameNS('*', k)[0]?.getElementsByTagNameNS('*', 'li') ?? [])].map((e) => e.textContent.split(',').map((q) => parseFloat(q) / 255)); return l.length > 1 && l.every((p) => p.length === 2 && p.every(Number.isFinite)) && l.some(([a, b]) => Math.abs(a - b) > 0.004) ? l.map((p) => p.map((q) => +q.toFixed(4))) : null; };
  const c = Object.fromEntries([['m', ''], ['r', 'Red'], ['g', 'Green'], ['b', 'Blue']].map(([k, s]) => [k, curva(`ToneCurvePV2012${s}`)]).filter(([, q]) => q));
  const tono = (h, s) => { const t = (n(h) * Math.PI) / 180, r = (n(s) / 100) * 0.5; return [+(r * Math.cos(t)).toFixed(3), +(r * Math.sin(t)).toFixed(3), 0]; };
  const r = { s: tono(v.ColorGradeShadowHue ? 'ColorGradeShadowHue' : 'SplitToningShadowHue', v.ColorGradeShadowSat ? 'ColorGradeShadowSat' : 'SplitToningShadowSaturation'), m: tono('ColorGradeMidtoneHue', 'ColorGradeMidtoneSat'), a: tono(v.ColorGradeHighlightHue ? 'ColorGradeHighlightHue' : 'SplitToningHighlightHue', v.ColorGradeHighlightSat ? 'ColorGradeHighlightSat' : 'SplitToningHighlightSaturation') };
  const bn = /true/i.test(v.ConvertToGrayscale ?? '') || v.Treatment === 'Black & White';
  const a = {
    pelicula: 'neutra', contraste: lim(n('Contrast2012') * 0.7), luces: lim(n('Highlights2012')), sombras: lim(n('Shadows2012')), blancos: lim(n('Whites2012')), negros: lim(n('Blacks2012')), saturacion: bn ? -100 : lim(n('Saturation')), vibranza: bn ? 0 : lim(n('Vibrance')),
    vineta: lim(n('PostCropVignetteAmount')), nitidez: lim(n('Sharpness') * 0.5, 0, 100), ...(n('Sharpness') ? { radioNitidez: +Math.min(3, Math.max(0.5, n('SharpenRadius', 1))).toFixed(1), lisasNitidez: lim(n('SharpenEdgeMasking'), 0, 100) } : {}), claridad: lim(n('Clarity2012')), textura: lim(n('Texture')), neblina: lim(n('Dehaze')), exposicion: +Math.min(3, Math.max(-3, n('Exposure2012'))).toFixed(2),
    ...(Object.keys(c).length ? { curvas: c } : {}), ...(Object.values(r).some((q) => q[0] || q[1]) ? { ruedas: r } : {}),
  };
  const nombre = [...(D.getElementsByTagNameNS('*', 'Name')[0]?.getElementsByTagNameNS('*', 'li') ?? [])][0]?.textContent?.trim(); return { nombre, a: Object.fromEntries(Object.entries(a).filter(([k, q]) => k === 'pelicula' || k === 'lisasNitidez' || q)) };
}
