// Ajustes por zonas, claridad, textura y neblina. Actúan sobre la luz de la escena, antes de la película.
//
// Todo sale de una rejilla de tamaño fijo en coordenadas del archivo: la pantalla y la exportación leen lo mismo.
// El relieve se mide con un filtro guiado y la neblina con el canal oscuro (He, Sun y Tang, 2009 y 2010).
import { balance } from './curva.js';

export const LADO_LOCAL = 1600, MAX_ZONAS = 8;
/** Lo que se puede cambiar en una zona, con su valor de partida. */
export const AJUSTES_ZONA = Object.freeze({ exp: 0, con: 0, luc: 0, som: 0, tem: 0, tin: 0, sat: 0, cla: 0, tex: 0, neb: 0, nit: 0 });
/** De dónde sale la forma: 0 pintada o detectada, 1 degradado, 2 círculo, 3 por luz o por color. */
export const TIPOS_ZONA = {
  pincel: { nombre: 'Pincel', forma: 0 }, degradado: { nombre: 'Degradado', forma: 1 }, circulo: { nombre: 'Círculo', forma: 2 },
  sujeto: { nombre: 'Sujeto', forma: 0 }, fondo: { nombre: 'Fondo', forma: 0 }, cielo: { nombre: 'Cielo', forma: 0 }, objeto: { nombre: 'Objeto', forma: 0 },
  luz: { nombre: 'Por luz', forma: 3 }, color: { nombre: 'Por color', forma: 3 },
};
const zonasDe = (a) => (a.zonas ?? []).slice(0, MAX_ZONAS);
const valor = (z, k) => z.v?.[k] ?? 0;
const activa = (z) => !z.oculta && Object.keys(AJUSTES_ZONA).some((k) => valor(z, k));
/** Si hay algo que calcular, y si hace falta medir el relieve y la neblina de la foto. */
export const hayLocales = (a) => !!(a.luces || a.sombras || a.claridad || a.textura || a.neblina || (a.zonas ?? []).length);
export const mideRelieve = (a) => !!(a.luces || a.sombras || a.claridad || a.textura || a.neblina || zonasDe(a).some((z) => !z.oculta && (z.rango || valor(z, 'luc') || valor(z, 'som') || valor(z, 'cla') || valor(z, 'tex') || valor(z, 'neb'))));
/** Si alguna parte de la foto lleva nitidez: entonces hay que medir su detalle. */
export const hayNitidez = (a) => a.nitidez > 0 || zonasDe(a).some((z) => activa(z) && valor(z, 'nit') > 0);
export const claveLocales = (a) => (hayLocales(a) ? [a.luces, a.sombras, a.claridad, a.textura, a.neblina, a.zonas] : 0);

/** Valores para el shader, en el orden de sus tablas. */
export function valoresZonas(a, balancear = balance) {
  const z = zonasDe(a), v = ([q, k]) => valor(q, k) / 100, n = (q, d) => (Number.isFinite(q) ? q : d);
  const s = { n: z.length, forma: [], sitio: [], rango: [], color: [], luz: [], det: [], nit: [], balance: [] };
  for (const q of z) {
    const t = TIPOS_ZONA[q.tipo] ?? TIPOS_ZONA.pincel, r = q.rango, g = q.g ?? [0, 0, 1, 1];
    s.forma.push(t.forma, q.reves ? 1 : 0, Math.max(0.01, n(q.borde, 60) / 100), activa(q) ? n(q.fuerza, 100) / 100 : 0);
    s.sitio.push(n(g[0], 0), n(g[1], 0), n(g[2], 1), n(g[3], 1));
    const color = q.tipo === 'color';
    s.rango.push(color ? 2 : q.tipo === 'luz' || r ? 1 : 0, n(r?.[0], 0) / 100, n(r?.[1], 100) / 100, Math.max(0.01, n(r?.[2], 30) / 100));
    s.color.push(n(q.ref?.[0], 0), n(q.ref?.[1], 0), 0.008 + 0.15 * (n(q.tol, 35) / 100) ** 1.5, (n(g[4], 0) * Math.PI) / 180);
    s.luz.push(valor(q, 'exp'), v([q, 'con']), v([q, 'luc']), v([q, 'som']));
    s.det.push(v([q, 'sat']), v([q, 'cla']), v([q, 'tex']), v([q, 'neb']));
    s.nit.push(v([q, 'nit']));
    s.balance.push(...balancear(valor(q, 'tem'), valor(q, 'tin')));
  }
  return s;
}

/** Entra en la parte común de los shaders que leen la escena. Necesita GRIS, u_tamF, u_exposicion y TRABAJO_A_SRGB. */
export const LOCALES = `
uniform highp sampler2DArray u_locales;   // 0: claridad, textura, neblina y luz; 1 y 2: lo pintado en cada zona
uniform vec4 u_local;                     // claridad, textura, neblina; w: si hay algo que hacer
uniform vec2 u_tramos;                    // luces y sombras de toda la foto
uniform vec3 u_aire;                      // color del velo de la neblina
uniform int u_nZonas;
uniform vec4 u_zForma[${MAX_ZONAS}], u_zSitio[${MAX_ZONAS}], u_zRango[${MAX_ZONAS}], u_zColor[${MAX_ZONAS}], u_zLuz[${MAX_ZONAS}], u_zDet[${MAX_ZONAS}];
uniform mat3 u_zBalance[${MAX_ZONAS}];
uniform float u_nit, u_zNit[${MAX_ZONAS}];   // nitidez de toda la foto y de cada zona
const vec3 LUMA = vec3(0.2627, 0.6780, 0.0593);
// Claridad de 0 a 1: el gris medio cae en 0,5 y los extremos se comprimen.
float luzDe(float l) { return 1.0 / (1.0 + exp2(-0.7 * log2(max(l, 1e-5) / GRIS))); }
// Color sin luz: las dos coordenadas de OKLab a la misma claridad. Lo casi negro no tiene color fiable.
vec2 tinteDe(vec3 x, float l) {
  vec3 c = max(TRABAJO_A_SRGB * x, 0.0) * (0.35 / max(l, 1e-5));
  vec3 q = pow(mat3(0.4122214708, 0.2119034982, 0.0883024619, 0.5363325363, 0.6806995451, 0.2817188376, 0.0514459929, 0.1073969566, 0.6299787005) * c, vec3(1.0 / 3.0));
  return vec2(1.9779984951 * q.x - 2.4285922050 * q.y + 0.4505937099 * q.z, 0.0259040371 * q.x + 0.7827717662 * q.y - 0.8086757660 * q.z);
}
/** Cuánto pertenece un punto a la zona i, de 0 a 1. \`v\` es su luz y \`w\` la de su entorno: por ella se reparten los tonos sin aplanar el detalle. */
float enZona(int i, vec2 s, float pintado, float v, float w, vec2 tinte) {
  vec4 f = u_zForma[i], g = u_zSitio[i], r = u_zRango[i]; float m = 1.0, k = 1.0;
  if (r.x > 1.5) { float d = length(tinte - u_zColor[i].xy) / u_zColor[i].z; k = (1.0 - smoothstep(0.55, 1.45, d)) * smoothstep(0.02, 0.10, v); }
  else if (r.x > 0.5) k = (r.y <= 0.0 ? 1.0 : smoothstep(r.y - r.w, r.y, w)) * (r.z >= 1.0 ? 1.0 : 1.0 - smoothstep(r.z, r.z + r.w, w));
  if (f.x == 1.0) { vec2 a = g.xy * u_tamF, d = g.zw * u_tamF - a; m = 1.0 - smoothstep(0.0, 1.0, dot(s * u_tamF - a, d) / max(dot(d, d), 1.0)); }
  else if (f.x == 2.0) {
    vec2 q = (s - g.xy) * u_tamF / max(u_tamF.x, u_tamF.y); float c = cos(u_zColor[i].w), n = sin(u_zColor[i].w);
    m = 1.0 - smoothstep(1.0 - f.z, 1.0, length(vec2(c * q.x + n * q.y, c * q.y - n * q.x) / max(g.zw, 1e-3)));
  } else if (f.x == 3.0) { m = k; k = 1.0; }
  if (f.x == 0.0) m = pintado;
  else { float p = pintado * 255.0 - 128.0; m = p > 0.5 ? mix(m, 1.0, min(p / 127.0, 1.0)) : p < -0.5 ? m * (pintado * 255.0 / 128.0) : m; }
  return (f.y > 0.5 ? 1.0 - m : m) * k;
}
// El detalle se midió en tonos visibles; la curva de cámara ya añade la mitad del contraste.
float marcar(float k) { return k <= 0.0 ? 1.0 : pow(clamp(1.0 + 2.2 * min(k, 1.5) * g_det, 0.3, 2.2), u_camara && !u_lineal ? 1.3 : 2.2); }
/** Luz de la escena con los ajustes de cada zona. \`s\` es el sitio del archivo, de 0 a 1. */
vec3 locales(vec3 x, vec2 s) {
  if (u_local.w == 0.0) return x * marcar(u_nit);
  vec4 b = textureLod(u_locales, vec3(s, 0.0), 0.0), q = vec4(0.0); vec3 d = u_local.xyz; float sat = 0.0, nit = u_nit;
  if (u_nZonas > 0) {
    vec4 p0 = textureLod(u_locales, vec3(s, 1.0), 0.0), p1 = textureLod(u_locales, vec3(s, 2.0), 0.0);
    float l = dot(x, LUMA), v = luzDe(l); vec2 t = tinteDe(x, l);
    for (int i = 0; i < u_nZonas; i++) {
      if (u_zForma[i].w == 0.0) continue;
      float m = u_zForma[i].w * enZona(i, s, i < 4 ? p0[i] : p1[i - 4], v, b.w - b.x, t);
      q += m * u_zLuz[i]; sat += m * u_zDet[i].x; d += m * u_zDet[i].yzw; nit += m * u_zNit[i];
      x = mix(x, max(u_zBalance[i] * x, 0.0), m);
    }
  }
  if (d.z > 0.0) { float k = min(d.z, 1.0) * 0.82 * b.z; 
    // El velo se quita casi todo sobre la luz; restarlo a cada color por separado los dispara en paredes y pieles.
    vec3 y = max((x - u_aire * k) / (1.0 - k), 0.0); float l0 = max(dot(x, LUMA), 1e-5), l1 = max(dot(y, LUMA), 0.14 * l0);
    x = max(mix(x * (l1 / l0), y * (l1 / max(dot(y, LUMA), 1e-5)), 0.30), 0.0); }
  else if (d.z < 0.0) x = mix(x, u_aire, min(-d.z, 1.0) * (0.20 + 0.50 * b.z));
  q.zw += u_tramos;
  // Luces y sombras se deciden por la luz de cada zona de la foto, no punto a punto: así bajan sin perder el relieve.
  float e = log2(max(dot(x, LUMA) * u_exposicion, 1e-5) / GRIS) + q.x;
  if (q.z != 0.0 || q.w != 0.0) { float w = clamp(b.w - b.x, 0.002, 0.998); e = mix(e, log2(w / (1.0 - w)) / 0.7 + log2(u_exposicion) + q.x, 0.80); }
  float g = q.x + q.z * 1.7 * smoothstep(0.1, 2.9, e) + q.w * 1.6 * smoothstep(0.5, -3.5, e) * smoothstep(-11.0, -6.0, e);
  float c = clamp(d.x, -1.0, 1.0), h = clamp(d.y, -1.0, 1.0);
  g += (c > 0.0 ? 6.5 : 7.0) * c * clamp(b.x, -0.20, 0.20) + (h > 0.0 ? 11.0 : 7.0) * h * clamp(b.y, -0.10, 0.10);
  x *= exp2(g) * marcar(nit);
  if (q.y != 0.0) { float gris = GRIS / u_exposicion; x = gris * pow(x / gris, vec3(exp2(0.8 * q.y))); }
  return sat == 0.0 ? x : max(mix(vec3(dot(x, LUMA)), x, max(0.0, 1.0 + sat)), 0.0);
}
`;

const CABEZA = `#version 300 es
precision highp float;
uniform sampler2D u_entra, u_otra, u_tercera;
uniform vec2 u_pixel, u_dir;
uniform float u_sigma;
out vec4 sale;
`;
/** Mínimo en una fila: dos pasadas dan el canal oscuro de un cuadrado. */
export const MINIMO = `${CABEZA}
void main() {
  ivec2 p = ivec2(gl_FragCoord.xy), t = textureSize(u_entra, 0) - 1, d = ivec2(u_dir); vec4 c = texelFetch(u_entra, p, 0); float m = c.z;
  for (int i = 1; i <= 9; i++) m = min(m, min(texelFetch(u_entra, clamp(p + d * i, ivec2(0), t), 0).z, texelFetch(u_entra, clamp(p - d * i, ivec2(0), t), 0).z));
  sale = vec4(c.xy, m, c.x * m);
}`;
export const BORROSA = `${CABEZA}
void main() {
  vec2 uv = gl_FragCoord.xy * u_pixel; vec4 s = texture(u_entra, uv); float w = 1.0; int n = int(ceil(u_sigma * 2.6));
  for (int i = 1; i <= n; i += 2) {
    float a = float(i), b = a + 1.0, p = exp(-0.5 * a * a / (u_sigma * u_sigma)), q = exp(-0.5 * b * b / (u_sigma * u_sigma)), k = p + q; vec2 d = u_dir * u_pixel * (a + q / k);
    s += k * (texture(u_entra, uv + d) + texture(u_entra, uv - d)); w += 2.0 * k;
  }
  sale = s / w;
}`;
/** Recta que mejor explica cada entorno: la propia luz (xy) y la neblina (zw) a partir de la luz. */
export const RECTA = `${CABEZA}
void main() {
  vec4 m = texelFetch(u_entra, ivec2(gl_FragCoord.xy), 0); float v = max(m.y - m.x * m.x, 0.0), a = v / (v + u_sigma), b = clamp((m.w - m.x * m.z) / (v + 0.0008), -4.0, 4.0);
  sale = vec4(a, m.x * (1.0 - a), b, m.z - b * m.x);
}`;
export const RELIEVE = `${CABEZA}
void main() {
  ivec2 p = ivec2(gl_FragCoord.xy); float v = texelFetch(u_entra, p, 0).x; vec4 g = texelFetch(u_otra, p, 0), f = texelFetch(u_tercera, p, 0);
  sale = vec4(v - g.x * v - g.y, v - f.x * v - f.y, clamp(g.z * v + g.w, 0.0, 1.0), v);
}`;
export const PASAR = `${CABEZA}
void main() { sale = texture(u_entra, gl_FragCoord.xy * u_pixel); }`;

/**
 * Color del velo a partir de la foto muy reducida (RGBA de coma flotante): la media de lo más claro entre lo que
 * tiene el canal oscuro más alto, que es lo más lejano.
 */
export function aireDe(px, w, h) {
  const n = w * h, o = new Float32Array(n), ord = [], R = 2;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    let m = Infinity;
    for (let j = Math.max(0, y - R); j <= Math.min(h - 1, y + R); j++) for (let i = Math.max(0, x - R); i <= Math.min(w - 1, x + R); i++) { const k = (j * w + i) * 4; m = Math.min(m, px[k], px[k + 1], px[k + 2]); }
    o[y * w + x] = m; ord.push(y * w + x);
  }
  ord.sort((a, b) => o[b] - o[a]);
  const l = ord.slice(0, Math.max(4, Math.round(n * 0.01))), s = [0, 0, 0];
  for (const i of l) for (let k = 0; k < 3; k++) s[k] += px[i * 4 + k] / l.length;
  // El velo apenas tiene color: así no tiñe la foto si lo más claro es una pared pintada.
  const y = s[0] * 0.2627 + s[1] * 0.6780 + s[2] * 0.0593;
  return s.map((v) => Math.max(0.02, y + (v - y) * 0.6));
}
