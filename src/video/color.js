// El revelado de la app en un clip de vídeo: película, luz y color pasan a una tabla 3D que la tarjeta gráfica aplica a cada cuadro.
import { AJUSTES } from '../motor/motor.js';
import { conImagen } from '../taller.js';

const N = 52;      // de 5 en 5: cada punto de la tabla es un color exacto de 8 bits
/** Lo que se puede llevar de una foto a un clip: lo que depende solo del color de cada punto. */
export const DE_COLOR = ['pelicula', 'intensidad', 'papel', 'filtroAm', 'filtroMa', 'exposicion', 'contraste', 'copia', 'negativo', 'forzado', 'blancos', 'negros', 'temperatura', 'tinte', 'saturacion', 'vibranza', 'pielTono', 'pielSat', 'pielLuz', 'primarios', 'curvas', 'ruedas', 'mezcla', 'niveles', 'lut', 'fuerzaLut'];
/** Color de una receta, sin lo que no cambia nada. */
export const colorDe = (a) => Object.fromEntries(DE_COLOR.filter((k) => a[k] !== undefined && JSON.stringify(a[k]) !== JSON.stringify(k === 'pelicula' ? 'neutra' : AJUSTES[k])).map((k) => [k, a[k]]));
const ajustesDe = (r) => ({ ...AJUSTES, pelicula: 'neutra', grano: 0, halo: 0, ...r });
/** ¿Cambia algo este revelado? */
export const conColor = (r) => !!r && Object.keys(r).length > 0;

const tablas = new Map();
/** Tabla de un revelado. La promesa lleva el resultado en `lista` cuando está. */
export function tabla(r) {
  const k = JSON.stringify(r); let p = tablas.get(k); if (p) return p;
  p = (async () => {
    const im = new ImageData(N * N, N); for (let b = 0, i = 0; b < N; b++) for (let g = 0; g < N; g++) for (let x = 0; x < N; x++, i += 4) { const o = (b * N * N + g * N + x) * 4; im.data.set([(x * 255) / (N - 1), (g * 255) / (N - 1), (b * 255) / (N - 1), 255], o); }
    const l = new OffscreenCanvas(N * N, N); l.getContext('2d').putImageData(im, 0, 0);
    return conImagen(await createImageBitmap(l), ajustesDe(r), async (m, a) => { const d = new Uint8Array(N * N * N * 4); for await (const q of m.exportar(a, 8)) for (let y = 0; y < q.h; y++) d.set(q.datos.subarray(y * q.w * 4, (y + 1) * q.w * 4), ((q.y + y) * N * N + q.x) * 4); return d; });
  })(); tablas.set(k, p); p.then((d) => { p.lista = d; }, () => tablas.delete(k)); if (tablas.size > 40) tablas.delete(tablas.keys().next().value); return p;
}

const V = `#version 300 es
out vec2 uv; void main() { vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2); uv = vec2(p.x, 1.0 - p.y); gl_Position = vec4(p * 2.0 - 1.0, 0, 1); }`;
const F = `#version 300 es
precision highp float; precision highp sampler3D; in vec2 uv; out vec4 s; uniform sampler2D u_im; uniform sampler3D u_t;
float azar(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }
void main() { vec3 c = texture(u_im, uv).rgb; s = vec4(texture(u_t, c * ${((N - 1) / N).toFixed(8)} + ${(0.5 / N).toFixed(8)}).rgb + (azar(gl_FragCoord.xy) - 0.5) / 255.0, 1); }`;
let gl = null, im, puestas = new Map();
function prepara() {
  gl = new OffscreenCanvas(2, 2).getContext('webgl2', { alpha: false, antialias: false, preserveDrawingBuffer: true }); if (!gl) throw new Error('Sin tarjeta gráfica para el color del vídeo.'); puestas = new Map(); const p = gl.createProgram();
  for (const [t, x] of [[gl.VERTEX_SHADER, V], [gl.FRAGMENT_SHADER, F]]) { const s = gl.createShader(t); gl.shaderSource(s, x); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s)); gl.attachShader(p, s); } gl.linkProgram(p); gl.useProgram(p); gl.uniform1i(gl.getUniformLocation(p, 'u_im'), 0); gl.uniform1i(gl.getUniformLocation(p, 'u_t'), 1);
  im = gl.createTexture(); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, im); for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
}
/** Pinta `fuente` en `destino` con el color de la tabla `d`. */
export function colorea(fuente, w, h, d, destino) {
  if (!gl || gl.isContextLost()) prepara(); const c = gl.canvas; if (c.width !== w || c.height !== h) { c.width = w; c.height = h; } gl.viewport(0, 0, w, h); gl.activeTexture(gl.TEXTURE1); let t = puestas.get(d);
  if (!t) { t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_3D, t); gl.texImage3D(gl.TEXTURE_3D, 0, gl.RGBA8, N, N, N, 0, gl.RGBA, gl.UNSIGNED_BYTE, d); for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_3D, k, gl.LINEAR); for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T, gl.TEXTURE_WRAP_R]) gl.texParameteri(gl.TEXTURE_3D, k, gl.CLAMP_TO_EDGE); puestas.set(d, t); if (puestas.size > 12) { const [k, x] = puestas.entries().next().value; gl.deleteTexture(x); puestas.delete(k); } }
  gl.bindTexture(gl.TEXTURE_3D, t); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, im); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, fuente); gl.drawArrays(gl.TRIANGLES, 0, 3);
  if (destino.width !== w || destino.height !== h) { destino.width = w; destino.height = h; } destino.getContext('2d', { alpha: false }).drawImage(c, 0, 0); return destino;
}
