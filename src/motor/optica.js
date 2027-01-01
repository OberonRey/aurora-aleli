// Óptica: lentes, vidrios y luz añadida. Ocurre en la luz de la escena, antes de la película.

import { COMUN } from './shaders.js';

export const NITIDA = `
uniform sampler2D u_capaLente;   // foto desenfocada; en alfa, el radio del desenfoque
uniform sampler2D u_reluz;       // luces añadidas: cuánto multiplica cada punto
uniform bool u_conReluz;
vec3 nitida(vec2 px, float paso) {
  vec3 x = aEscena(leer(px, paso)) * g_luz;
  return u_conReluz ? x * texture(u_reluz, g_sitio / u_tamF).rgb : x;
}
// Lectura rápida para promediar o desviar: sin el arreglo fino de bordes de color.
vec3 suave(vec2 px, float paso) {
  vec2 s = enArchivo(px); float v = 1.0;
  if (u_lente) { vec2 c = (s - 0.5) * u_tamF; float r = dot(c, c) * u_radios.y * u_radios.y; v = 1.0 / max(1.0 + r * (u_vin.x + r * (u_vin.y + r * u_vin.z)), 0.1); }
  float lod = max(0.0, log2(paso) - 1.0); vec2 a = paso * vec2(0.125, 0.375) / u_tamF, b = paso * vec2(0.375, -0.125) / u_tamF;
  vec4 m = 0.25 * (textureLod(u_foto, s + a, lod) + textureLod(u_foto, s - a, lod) + textureLod(u_foto, s + b, lod) + textureLod(u_foto, s - b, lod));
  vec3 x = aEscena(m.rgb) * v; g_det = m.a;
  return u_conReluz ? x * texture(u_reluz, s).rgb : x;
}
vec2 girar(vec2 v, float t) { float c = cos(t), s = sin(t); return vec2(c * v.x + s * v.y, c * v.y - s * v.x); }
`;
/** Solo se compila lo que se usa: `v` es el tipo de vidrio y `ojo`, si hay ojo de pez. */
export const cruda = ({ lente, vidrio, ojo }) => `${COMUN}${NITIDA}
#define LENTE ${lente ? 1 : 0}
#define VIDRIO ${vidrio}
#define OJO ${ojo ? 1 : 0}
uniform vec4 u_lenteFx;          // hay capa, px de foto por px de capa, ojo de pez, redondo
uniform vec4 u_vidrio;           // tipo, ancho en px, fuerza, ángulo
uniform vec4 u_vidrio2;          // centro en px, tamaño en px, zona
uniform int u_corteVidrio;

// La capa desenfocada es más pequeña que la foto: los desenfoques leves se calculan aquí a tamaño real.
vec3 conLente(vec2 px, float paso) {
  px = clamp(px, vec2(0.5), u_tam - 0.5);
#if LENTE == 0
  return nitida(px, paso);
#else
  vec4 l = texture(u_capaLente, px / u_tam);
  float radio = l.a * u_lenteFx.y;
  if (l.a > 3.0) { g_det = 0.0; return l.rgb; }
  vec3 x = nitida(px, paso);
  if (radio < 0.4 * max(1.0, paso)) return x;
  float p = max(paso, radio * 0.55), det = g_det;
  for (int i = 0; i < 12; i++) {
    float t = float(i) * 2.39996, r = radio * sqrt((float(i) + 0.5) / 12.0);
    x += suave(px + r * vec2(cos(t), sin(t)), p); det += g_det;
  }
  g_det = det / 13.0 * (1.0 - smoothstep(1.2, 3.0, l.a));
  return mix(x / 13.0, l.rgb, smoothstep(1.2, 3.0, l.a));
#endif
}
vec3 desviada(vec2 px, float paso) {
  px = clamp(px, vec2(0.5), u_tam - 0.5);
#if LENTE == 0
  return suave(px, paso);
#else
  vec4 l = texture(u_capaLente, px / u_tam);
  vec3 x = suave(px, max(paso, l.a * u_lenteFx.y)); float k = smoothstep(0.3, 2.0, l.a); g_det *= 1.0 - k;
  return mix(x, l.rgb, k);
#endif
}

#if VIDRIO > 0
// Vidrio con canales o esmerilado, y cristal tallado. Cada uno desvía la mirada a otro punto de la foto.
vec3 porVidrio(vec2 px, float paso, float w) {
  float f = u_vidrio.z * w;
#if VIDRIO == 1
                                                               // canales: cada uno es una lente cilíndrica
    vec2 d = vec2(cos(u_vidrio.w), sin(u_vidrio.w));
    float s = dot(px - 0.5 * u_tam, d) / u_vidrio.y, t = fract(s) - 0.5, k = 0.4 + 4.6 * f * f + 1.6 * f;
    float curvo = t * (1.0 + 1.4 * t * t);
    vec2 q = px + d * curvo * u_vidrio.y * k * w, a = d * u_vidrio.y * (0.02 + 0.05 * f) * w;
    float p = max(paso, u_vidrio.y * 0.03 * k * w);
    vec3 x = 0.25 * (desviada(q - a * 1.5, p) + desviada(q - a * 0.5, p) + desviada(q + a * 0.5, p) + desviada(q + a * 1.5, p));
    float filo = smoothstep(0.40, 0.5, abs(t));
    return x * (1.0 + w * (0.22 * t - 0.20 * filo)) + w * 0.035 * smoothstep(0.30, 0.42, t) * (1.0 - filo) * (x + 0.05);
#elif VIDRIO == 2
                                                               // esmerilado: grano del vidrio y difusión
    float g = u_vidrio.y, R = max(u_tam.x, u_tam.y) * (0.003 + 0.040 * f) * w, j = azar(px * 4.0, 91u) * 6.2831853; uint s = 77u; vec3 x = vec3(0.0);
    vec2 onda = vec2(ruido(px / g, s), ruido(px / g + 57.0, s)) + 0.5 * vec2(ruido(px / g * 2.3, s), ruido(px / g * 2.3 + 31.0, s)) - 0.75;
    for (int i = 0; i < 28; i++) { float t = float(i) * 2.39996 + j, r = R * sqrt((float(i) + 0.5) / 28.0); x += desviada(px + onda * R * 0.9 + r * vec2(cos(t), sin(t)), max(paso, R * 0.30)); }
    return x / 28.0 * (1.0 + w * (0.10 * (onda.x + onda.y) + 0.035 * (azar(px / max(paso, g * 0.05), 5u) - 0.5)));
#else
  // Cristal tallado delante de la lente: cada cara desplaza la imagen y separa un poco los colores.
  float R = u_vidrio2.z; vec2 p = girar(px - u_vidrio2.xy, u_vidrio.w) / R, n = vec2(0.0); float dentro = 1.0, junta = 1.0, cara = 0.0, fuerza = 1.0;
  if (u_corteVidrio == 0) { n = vec2(1.0, 0.0); dentro = smoothstep(-0.02, 0.05, p.x); junta = abs(p.x); fuerza = 0.7 + 0.5 * clamp(p.x, 0.0, 1.0); }
  else if (u_corteVidrio == 1) { n = vec2(sign(p.x), 0.0); junta = abs(p.x); dentro = smoothstep(1.0, 0.96, max(abs(p.x), abs(p.y))); junta = min(junta, 1.0 - max(abs(p.x), abs(p.y))); }
  else {
    float N = u_corteVidrio == 2 ? 3.0 : u_corteVidrio == 3 ? 4.0 : u_corteVidrio == 4 ? 6.0 : 8.0, g = 6.2831853 / N;
    float t = atan(p.y, p.x) + (N == 4.0 ? 0.7853982 : N == 3.0 ? 0.5235988 : 0.0), k = floor(t / g + 0.5), a = k * g - (N == 4.0 ? 0.7853982 : N == 3.0 ? 0.5235988 : 0.0);
    n = vec2(cos(a), sin(a)); float alto = dot(p, n), mesa = N == 3.0 ? 0.0 : N == 8.0 ? 0.30 : 0.34, lado = abs(t / g + 0.5 - floor(t / g + 0.5) - 0.5);
    float borde = N == 3.0 ? 0.62 : 0.86;
    dentro = smoothstep(borde, borde - 0.035, alto); cara = k;
    junta = min(borde - alto, (0.5 - lado) * g * alto);
    if (u_corteVidrio == 5 && alto > 0.58) { fuerza = -0.65; junta = min(junta, alto - 0.58); }
    if (alto < mesa) { fuerza = 0.0; junta = mesa - alto; } else if (mesa > 0.0) junta = min(junta, alto - mesa);
  }
  if (dentro * w < 0.002) return conLente(px, paso);
  vec2 d = girar(n * fuerza, -u_vidrio.w) * -R * 0.62 * u_vidrio.z;
  vec3 x = vec3(desviada(px + d * 0.955, paso).r, desviada(px + d, paso).g, desviada(px + d * 1.05, paso).b);
  if (fuerza == 0.0) x *= 1.04; else x = mix(x, desviada(px, paso), 0.16) * (1.0 + 0.10 * sin(cara * 2.4 + 0.6));
  float arista = smoothstep(0.030, 0.0, junta);
  x = x * (1.0 - 0.18 * arista) + arista * 0.35 * (x + 0.04) * (0.7 + 0.9 * vec3(0.5 + 0.5 * cos(6.2832 * (p.x * 1.3 + p.y) + vec3(0.0, 2.1, 4.2))));
  return dentro * w > 0.998 ? x : mix(conLente(px, paso), x, dentro * w);
#endif
}
#endif
vec3 cruda(vec2 px, float paso) {
  float sombra = 1.0;
#if OJO
  {                                                            // ojo de pez
    vec2 c = 0.5 * u_tam, v = px - c; float T = u_lenteFx.z, R = u_lenteFx.w > 0.5 ? 0.5 * min(u_tam.x, u_tam.y) * 0.97 : length(c), r = length(v) / R;
    if (u_lenteFx.w > 0.5) { sombra = smoothstep(1.0, 0.985, r) * (1.0 - 0.45 * smoothstep(0.72, 1.0, r)); if (r >= 1.0) return vec3(0.0); }
    float q = tan(min(r, 1.0) * T) / tan(T) * (u_lenteFx.w > 0.5 ? 1.16 : 1.0);
    float co = cos(min(r, 1.0) * T); paso *= max(1.0, T / (co * co * tan(T)));
    px = c + (r > 1e-5 ? v / r * q : v);
  }
#endif
  vec3 x;
#if VIDRIO == 0
  x = conLente(px, paso);
#else
  {
    float w = 1.0;
    if (u_vidrio2.w > 2.5) w = texture(u_mascara, enArchivo(px)).b;
    else if (u_vidrio2.w > 1.5) w = smoothstep(0.97, 1.03, length(px - u_vidrio2.xy) / u_vidrio2.z);
    else if (u_vidrio2.w > 0.5) w = 1.0 - texture(u_mascara, enArchivo(px)).r;
    x = w > 0.002 ? porVidrio(px, paso, w) : conLente(px, paso);
  }
#endif
  return locales(x, enArchivo(px)) * sombra;
}
uniform vec2 u_desp, u_origen;
uniform float u_paso, u_alto;
out vec4 sale;
void main() {
  vec2 f = gl_FragCoord.xy; if (u_alto > 0.0) f.y = u_alto - f.y;
  vec2 px = (f + u_desp) * u_paso - u_origen;
  if (px.x < 0.0 || px.y < 0.0 || px.x >= u_tam.x || px.y >= u_tam.y) { sale = vec4(0.0); return; }
  sale = vec4(min(cruda(px, u_paso), 200.0), 1.0);
}`;
