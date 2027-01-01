// Pasadas que calculan la foto desenfocada, los destellos y las luces añadidas.
import { COMUN } from './shaders.js';
import { NITIDA } from './optica.js';

const ABERTURA = `
uniform int u_tipoLente;   // 1 moderna, 2 clásica, 3 remolino, 4 formas, 5 anamórfica, 6 maqueta, 8 pétalos
uniform int u_forma;       // 0 burbuja, 1 corazón, 2 estrella, 3 aro
uniform vec2 u_centro;     // en uv
uniform float u_aspecto;
// Forma del desenfoque: cuánta luz deja pasar cada punto (|u| <= 1) según el sitio de la foto.
float abertura(vec2 u, vec2 uv) {
  float r = length(u);
  vec2 c = (uv - u_centro) * vec2(u_aspecto, 1.0); float d = length(c); vec2 n = d > 1e-4 ? c / d : vec2(0.0, 1.0);
  if (u_tipoLente == 3 || u_tipoLente == 2) {                  // ojo de gato: el barrilete recorta el disco
    float k = (u_tipoLente == 3 ? 1.05 : 0.42) * smoothstep(0.04, 0.62, d);
    float a = max(length(u + n * k * 0.5), length(u - n * k * 0.5));
    float borde = smoothstep(1.04, 0.93, a);
    return borde * (u_tipoLente == 2 ? 0.75 + 0.55 * smoothstep(0.6, 0.98, a) : 0.85 + 0.35 * smoothstep(0.65, 0.98, a));
  }
  if (u_tipoLente == 5) return smoothstep(1.05, 0.92, length(u * vec2(1.85, 1.0)));
  if (u_tipoLente == 8) {                                      // pétalo: punta hacia fuera
    float a = dot(u, n), b = abs(dot(u, vec2(-n.y, n.x))), t = clamp(a * 0.5 + 0.5, 0.0, 1.0);
    float ancho = 0.58 * pow(sin(3.14159 * pow(t, 0.62)), 0.85);
    return smoothstep(ancho + 0.035, ancho - 0.035, b) * step(abs(a), 1.0) * (0.65 + 0.6 * t);
  }
  if (u_tipoLente == 4) {
    if (u_forma == 0) return smoothstep(1.03, 0.95, r) * (0.28 + 1.0 * smoothstep(0.70, 0.96, r) + 0.12 * smoothstep(0.5, 0.0, length(u - vec2(-0.35, -0.38))));
    if (u_forma == 3) return smoothstep(1.03, 0.95, r) * smoothstep(0.50, 0.58, r);
    if (u_forma == 2) { float a = atan(u.x, -u.y), k = 1.2566371, q = abs(mod(a + 0.5 * k, k) - 0.5 * k); vec2 p = r * vec2(cos(q), sin(q)), e = vec2(1.0, 0.0), i = 0.42 * vec2(cos(0.6283185), sin(0.6283185)); vec2 l = i - e; float lado = l.x * (p.y - e.y) - l.y * (p.x - e.x); return smoothstep(-0.03, 0.03, lado / length(l)) * step(r, 1.05); }
    vec2 p = vec2(abs(u.x), -u.y) * 1.08 + vec2(0.0, 0.52);    // corazón
    float dist = p.y + p.x > 1.0 ? sqrt(dot(p - vec2(0.25, 0.75), p - vec2(0.25, 0.75))) - 0.35355 : sqrt(min(dot(p - vec2(0.0, 1.0), p - vec2(0.0, 1.0)), dot(p - 0.5 * max(p.x + p.y, 0.0), p - 0.5 * max(p.x + p.y, 0.0)))) * sign(p.x - p.y);
    return smoothstep(0.03, -0.03, dist);
  }
  return smoothstep(1.03, 0.95, r) * (0.92 + 0.12 * smoothstep(0.7, 1.0, r));
}
`;
const PIEZA = `#version 300 es
precision highp float;
precision highp int;
uniform sampler2D u_entra, u_puntos, u_cercania;
uniform vec2 u_pixel;     // 1 / tamaño de la capa
uniform float u_radio;    // desenfoque máximo, en px de la capa
`;

// Foto reducida con su radio de desenfoque en alfa: positivo detrás del foco, negativo delante.
export const L_FOCO = `${COMUN}${NITIDA}
uniform float u_paso, u_radio, u_aspecto;
uniform int u_tipoLente;
uniform vec4 u_foco;        // cercanía enfocada, margen, hay mapa de distancia, enfoca al sujeto
uniform vec4 u_zonaLente;   // centro en uv, tamaño, ángulo
uniform sampler2D u_distancia;
out vec4 sale;
void main() {
  vec2 px = gl_FragCoord.xy * u_paso, uv = px / u_tam;
  vec3 x = min(nitida(px, u_paso), 60.0); vec2 s = g_sitio / u_tamF; float c;
  if (u_tipoLente == 6) {
    vec2 v = girar((uv - u_zonaLente.xy) * vec2(u_aspecto, 1.0), u_zonaLente.w);
    c = u_radio * smoothstep(0.0, 1.0, (abs(v.y) - u_zonaLente.z * 0.5) / 0.55);
  } else if (u_tipoLente == 8) {
    float d = length((uv - u_zonaLente.xy) * vec2(u_aspecto, 1.0));
    c = u_radio * smoothstep(0.0, 1.0, (d - u_zonaLente.z) / 0.42);
  } else {
    float d = u_foco.z > 0.5 ? texture(u_distancia, s).r : texture(u_mascara, s).r;
    float e = u_foco.x - d; c = sign(e) * max(abs(e) - u_foco.y, 0.0) * u_radio * 1.25;
    if (u_foco.w > 0.5) c *= 1.0 - smoothstep(0.4, 0.95, texture(u_mascara, s).r);     // enfocar al sujeto lo enfoca entero
    c = clamp(c, -u_radio, u_radio);
  }
  sale = vec4(x, c);
}`;
// Luces pequeñas y brillantes: se separan para dibujar cada una con la forma de la lente.
export const L_PUNTOS = `${PIEZA}
uniform float u_umbral;
out vec4 sale;
float exceso(vec3 c) { float l = max(c.r, max(c.g, c.b)); return max(l - u_umbral, 0.0); }
void main() {
  vec2 uv = gl_FragCoord.xy * u_pixel; vec3 c = texelFetch(u_entra, ivec2(gl_FragCoord.xy), 0).rgb;
  float e = exceso(c); if (e <= 0.0) { sale = vec4(0.0, 0.0, 0.0, 1.0); return; }
  float m = 0.0;
  for (int i = 0; i < 24; i++) { float t = float(i) * 2.39996, r = i < 8 ? 14.0 : i < 16 ? 26.0 : 40.0; m += step(0.0, exceso(texture(u_entra, uv + u_pixel * r * vec2(cos(t), sin(t))).rgb) - 0.15 * e); }
  float l = max(c.r, max(c.g, c.b));
  sale = vec4(c * (e / l) * (1.0 - smoothstep(0.35, 0.8, m / 24.0)), 1.0);    // un cielo blanco no es un punto de luz
}`;
// Hasta dónde llegan los objetos borrosos de delante, para que invadan lo que está enfocado.
export const L_CERCA = `${PIEZA}
uniform bool u_ensancha;
out vec4 sale;
void main() {
  float m = 0.0;
  if (!u_ensancha) { for (int j = 0; j < 4; j++) for (int i = 0; i < 4; i++) m = max(m, -texelFetch(u_entra, min(ivec2(gl_FragCoord.xy) * 16 + ivec2(i, j) * 5, textureSize(u_entra, 0) - 1), 0).a); }
  else for (int j = -6; j <= 6; j++) for (int i = -6; i <= 6; i++) { ivec2 q = ivec2(gl_FragCoord.xy) + ivec2(i, j); if (q.x < 0 || q.y < 0 || any(greaterThanEqual(q, textureSize(u_entra, 0)))) continue; float c = texelFetch(u_entra, q, 0).r; if (c + 12.0 > 16.0 * length(vec2(i, j))) m = max(m, c); }
  sale = vec4(m, 0.0, 0.0, 1.0);
}`;
export const L_REUNIR = `${PIEZA}${ABERTURA}
out vec4 sale;
void main() {
  vec2 uv = gl_FragCoord.xy * u_pixel; ivec2 q = ivec2(gl_FragCoord.xy);
  vec4 c0 = texelFetch(u_entra, q, 0); c0.rgb -= texelFetch(u_puntos, q, 0).rgb;
  float a0 = abs(c0.a), cerca = texture(u_cercania, uv).r, R = max(a0, cerca);
  if (R < 0.6) { sale = vec4(c0.rgb, a0); return; }
  vec4 lejos = vec4(c0.rgb, 1.0) * 1.0, delante = vec4(0.0); float total = 1.0;
  float giro = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) * 0.9;
  for (int k = 1; k <= 8; k++) {
    int n = 6 * k; float r = float(k) / 8.0 - 0.03;
    for (int i = 0; i < n; i++) {
      float t = (float(i) + giro) * 6.2831853 / float(n) + float(k); vec2 u = r * vec2(cos(t), sin(t));
      float w = abertura(-u, uv); total += w; if (w < 0.01) continue;
      vec2 p = uv + u * R * u_pixel; if (p.x < 0.0 || p.y < 0.0 || p.x > 1.0 || p.y > 1.0) { total -= w; continue; }
      vec4 s = textureLod(u_entra, p, 0.0); s.rgb -= textureLod(u_puntos, p, 0.0).rgb;
      float d = r * R, propio = abs(s.a);
      if (s.a > c0.a) propio = min(propio, a0);                 // lo de detrás no se derrama sobre lo de delante
      float cubre = clamp(propio - d + 1.5, 0.0, 1.5) / 1.5 * w;
      if (s.a < -0.8 && s.a < c0.a - 0.5) delante += vec4(s.rgb, 1.0) * cubre; else lejos += vec4(s.rgb, 1.0) * cubre;
    }
  }
  vec3 y = lejos.rgb / lejos.a; float alfa = clamp(1.9 * delante.a / total, 0.0, 1.0);
  if (delante.a > 0.0) y = mix(y, delante.rgb / delante.a, alfa);
  sale = vec4(max(y, 0.0), mix(a0, R, alfa));
}`;
// Alisa los huecos entre muestras sin perder el borde de lo enfocado.
export const L_ALISAR = `${PIEZA}
out vec4 sale;
void main() {
  vec2 uv = gl_FragCoord.xy * u_pixel; vec4 c = texelFetch(u_entra, ivec2(gl_FragCoord.xy), 0);
  float R = c.a / 6.5; if (R < 0.7) { sale = c; return; }
  vec4 s = vec4(c.rgb, 1.0);
  for (int i = 0; i < 24; i++) { float t = float(i) * 2.39996, r = R * sqrt((float(i) + 0.5) / 24.0); vec4 q = textureLod(u_entra, uv + u_pixel * r * vec2(cos(t), sin(t)), 0.0); s += vec4(q.rgb, 1.0) * smoothstep(0.35, 0.8, q.a / c.a) * smoothstep(2.6, 1.5, q.a / c.a); }
  sale = vec4(s.rgb / s.a, c.a);
}`;
// Cada luz se dibuja como una pieza con la forma de la abertura.
export const L_LUZ_V = `#version 300 es
precision highp float;
precision highp int;
uniform sampler2D u_entra, u_puntos;
uniform ivec2 u_rejilla;
uniform float u_brillo;
flat out vec4 v_color;    // color y radio con signo
flat out vec2 v_uv;
void main() {
  ivec2 g = ivec2(gl_VertexID % u_rejilla.x, gl_VertexID / u_rejilla.x), tam = textureSize(u_entra, 0);
  gl_Position = vec4(9.0, 9.0, 0.0, 1.0); gl_PointSize = 1.0; v_color = vec4(0.0); v_uv = vec2(0.0);
  vec2 uv0 = (vec2(g) * 2.0 + 1.0) / vec2(tam); float c = textureLod(u_entra, uv0, 0.0).a; int s = abs(c) > 26.0 ? 4 : abs(c) > 11.0 ? 2 : 1;
  if (g.x % s != 0 || g.y % s != 0 || abs(c) < 0.8) return;
  float celda = float(s * 2); vec2 uv = (vec2(g) * 2.0 + celda * 0.5) / vec2(tam); if (uv.x >= 1.0 || uv.y >= 1.0) return;
  for (int k = 0; k < 4; k++) { float v = textureLod(u_entra, uv + (k < 2 ? vec2(float(k * 2 - 1) * 3.0, 0.0) : vec2(0.0, float(k * 2 - 5) * 3.0)) / vec2(tam), 0.0).a; if (abs(v - c) > 0.35 * abs(c)) return; }   // en el filo de otra cosa no nace una luz
  vec3 e = textureLod(u_puntos, uv, log2(celda)).rgb * celda * celda; c = textureLod(u_entra, uv, 0.0).a; float r = max(abs(c), 1.0);
  e *= u_brillo / (3.14159 * r * r) * smoothstep(0.8, 2.5, abs(c));
  if (max(e.r, max(e.g, e.b)) < 0.0006) return;
  v_color = vec4(e, c); v_uv = uv; gl_Position = vec4(uv * 2.0 - 1.0, 0.0, 1.0); gl_PointSize = 2.0 * r * 1.04 + 1.0;
}`;
export const L_LUZ_F = `${PIEZA}${ABERTURA}
flat in vec4 v_color;
flat in vec2 v_uv;
out vec4 sale;
void main() {
  vec2 u = (gl_FragCoord.xy * u_pixel - v_uv) / u_pixel / max(abs(v_color.a), 1.0);
  float w = abertura(u, v_uv); if (w <= 0.0) discard;
  float aqui = texelFetch(u_entra, ivec2(gl_FragCoord.xy), 0).a;
  if (v_color.a > 0.0) w *= smoothstep(-0.05, 0.40, aqui / v_color.a);      // tapada por lo que hay delante
  sale = vec4(v_color.rgb * w, 0.0);
}`;
// Reflejo de las luces al otro lado de la foto, como en el cine.
export const L_REFLEJO = `${PIEZA}
uniform vec3 u_peso;
out vec4 sale;
void main() {
  vec2 uv = gl_FragCoord.xy * u_pixel, p = 0.5 - (uv - 0.5) / 0.82, q = 0.5 - (uv - 0.5) / 0.46; vec3 x = vec3(0.0); float asp = u_pixel.y / u_pixel.x;
  for (int i = 0; i < 20; i++) { float t = float(i) * 2.39996, r = sqrt((float(i) + 0.5) / 20.0); vec2 d = r * vec2(cos(t) * 0.5, sin(t) * asp);
    x += textureLod(u_puntos, p + d * 0.016, 3.0).rgb + 0.35 * textureLod(u_puntos, q + d * 0.045, 4.0).rgb * vec3(0.7, 0.8, 1.2); }
  sale = vec4(x / 20.0 * u_peso, 1.0);
}`;
export const L_SUMA = `${PIEZA}
uniform vec3 u_peso;
out vec4 sale;
void main() { sale = vec4(texture(u_entra, gl_FragCoord.xy * u_pixel).rgb * u_peso, 1.0); }`;

// ---- Reiluminar ----
export const L_RELUZ = `#version 300 es
precision highp float;
precision highp int;
uniform sampler2D u_foto, u_distancia, u_mascara;
uniform vec2 u_pixel, u_medida;    // medida: ancho y alto con lado largo 1
uniform bool u_hayMapa;
uniform float u_lodLuz, u_escala;
uniform vec4 u_cuarto, u_fondo;    // color y cantidad
uniform int u_n;
uniform vec4 u_sitio[4];           // x, y, altura, tamaño
uniform vec4 u_color[4];           // color y fuerza
uniform vec4 u_barra[4];           // es barra, dirección, largo
out vec4 sale;
float D(vec2 uv) { return u_hayMapa ? textureLod(u_distancia, uv, 0.0).r : texture(u_mascara, uv).r * 0.7; }
const float RELIEVE = 0.62;
void main() {
  vec2 uv = gl_FragCoord.xy * u_pixel; float d = D(uv); vec2 e = u_pixel * 2.5;
  // Volumen a partir de la distancia, con el salto de los bordes limitado.
  vec2 g = vec2(0.0); float w = 0.0;
  for (int k = 1; k <= 3; k++) { float s = float(k); vec2 h = vec2(D(uv + vec2(e.x * s, 0.0)) - D(uv - vec2(e.x * s, 0.0)), D(uv + vec2(0.0, e.y * s)) - D(uv - vec2(0.0, e.y * s))) / (2.0 * s); vec2 f = 1.0 / (1.0 + 900.0 * h * h); g += h * f; w += 1.0; }
  g /= w; g /= e * u_medida; vec3 n = normalize(vec3(-g * RELIEVE * 1.6, 1.0));
  vec3 p = vec3(uv * u_medida, d * RELIEVE);
  float y = dot(textureLod(u_foto, uv, u_lodLuz).rgb * u_escala, vec3(0.26, 0.68, 0.06));
  float alza = mix(1.0, clamp(0.16 / (y + 0.012), 0.5, 7.0), 0.62);     // una luz nueva también llega a las sombras
  float fig = texture(u_mascara, uv).r, atras = u_hayMapa ? max(1.0 - fig, 0.0) * smoothstep(0.75, 0.25, d) : 1.0 - fig;
  vec3 x = u_cuarto.rgb * u_cuarto.a;                        // la luz que ya había en la foto
  vec3 suma = vec3(0.0);
  suma += u_fondo.rgb * u_fondo.a * atras * alza;
  for (int i = 0; i < u_n; i++) {
    vec3 l = vec3(u_sitio[i].xy * u_medida, u_sitio[i].z);
    if (u_barra[i].x > 0.5) { vec2 b = u_barra[i].yz; l.xy += b * clamp(dot(p.xy - l.xy, b), -u_barra[i].w, u_barra[i].w); }
    vec3 v = l - p; float r = length(v); v /= max(r, 1e-3);
    float luz = max((dot(n, v) + 0.22) / 1.22, 0.0) / (1.0 + pow(r / u_sitio[i].w, 2.0) * 3.0);
    if (u_sitio[i].z < d * RELIEVE) luz += pow(1.0 - max(n.z, 0.0), 1.5) * 0.9 / (1.0 + pow(r / u_sitio[i].w, 2.0) * 3.0) * smoothstep(0.0, 0.3, d * RELIEVE - u_sitio[i].z);
    float sombra = 1.0;                       // lo que hay en medio tapa la luz
    float j = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
    for (int k = 0; k < 24; k++) { float t = (float(k) + j) / 24.0 * min(1.0, 0.55 / r) ; vec3 q = p + vec3(0.0, 0.0, 0.012) + (l - p) * t; vec2 u = q.xy / u_medida; if (u.x < 0.0 || u.y < 0.0 || u.x > 1.0 || u.y > 1.0) break; float h = D(u) * RELIEVE - q.z; sombra = min(sombra, 1.0 - smoothstep(0.015, 0.09, h) * smoothstep(0.42, 0.18, h)); }
    suma += u_color[i].rgb * u_color[i].a * luz * mix(0.25, 1.0, sombra) * alza;
  }
  sale = vec4(x + suma, 1.0);
}`;
