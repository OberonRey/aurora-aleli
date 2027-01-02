// Óptica: lentes, vidrios, prismas y luz añadida. Ocurre en la luz de la escena, antes de la película.

import { ARCOIRIS, PRISMA } from './prisma.js';
import { COMUN } from './shaders.js';

export const NITIDA = `
uniform sampler2D u_capaLente;   // foto desenfocada; en alfa, el radio del desenfoque
uniform sampler2D u_reluz;       // luces añadidas: cuánto multiplica cada punto
uniform bool u_conReluz;
uniform vec4 u_hora;             // cantidad de ambiente, exposición, compresión de las luces, desaturación; x < 0: sin ambiente
uniform float u_horaLod;         // nivel de la foto donde se lee la luz de alrededor
uniform vec3 u_horaSombra, u_horaLuz;      // color de las zonas en sombra y de las que recibían el sol
// Otra hora del día. Se calcula en cada punto de la foto, a tamaño real: así no asoman bordes claros junto al pelo.
vec3 otraHora(vec3 x, float e) {
  float y = max(dot(x, vec3(0.26, 0.68, 0.06)), 1e-5), t = y / (y + 0.5);
  float k = u_hora.y / (1.0 + 6.0 * u_hora.z * max(0.5 * (y + e) - 0.10, 0.0)) * mix(1.0, y / (y + 0.045), min(u_hora.z * 1.3, 1.0));      // se mira también el entorno: así las manchas de sol no se quedan en gris
  vec3 c = mix(x, vec3(y), u_hora.w) * mix(u_horaSombra, u_horaLuz, smoothstep(0.06, 0.86, t)) * k;
  return mix(x, c, u_hora.x);
}
vec3 reluzar(vec3 x, vec2 s) {
  if (u_hora.x < 0.0) return x * texture(u_reluz, s).rgb;
  // La textura lleva dos mitades: lo que suman las lámparas y el resplandor que dejan en el aire.
  float m = 0.5 / float(textureSize(u_reluz, 0).y), v = clamp(s.y * 0.5, m, 0.5 - m);
  float y = dot(x, vec3(0.26, 0.68, 0.06)); vec3 pinta = x / (1.0 + 1.6 * u_hora.z * u_hora.x * y);      // lo que estaba al sol no puede brillar más que lo demás bajo una lámpara
  float e = dot(aEscena(textureLod(u_foto, s, u_horaLod).rgb), vec3(0.26, 0.68, 0.06));
  return otraHora(x, e) + pinta * texture(u_reluz, vec2(s.x, v)).rgb + texture(u_reluz, vec2(s.x, v + 0.5)).rgb;
}
vec3 nitida(vec2 px, float paso) {
  vec3 x = aEscena(leer(px, paso)) * g_luz;
  return u_conReluz ? reluzar(x, g_sitio / u_tamF) : x;
}
// Lectura rápida para promediar o desviar: sin el arreglo fino de bordes de color.
vec3 suave(vec2 px, float paso) {
  vec2 s = enArchivo(px); float v = 1.0;
  if (u_lente) { vec2 c = (s - 0.5) * u_tamF; float r = dot(c, c) * u_radios.y * u_radios.y; v = 1.0 / max(1.0 + r * (u_vin.x + r * (u_vin.y + r * u_vin.z)), 0.1); }
  float lod = max(0.0, log2(paso * finura()) - 1.0); vec2 a = paso * vec2(0.125, 0.375) / u_tamF, b = paso * vec2(0.375, -0.125) / u_tamF;
  vec4 m = 0.25 * (textureLod(u_foto, s + a, lod) + textureLod(u_foto, s - a, lod) + textureLod(u_foto, s + b, lod) + textureLod(u_foto, s - b, lod));
  vec3 x = aEscena(m.rgb) * v; g_det = m.a;
  return u_conReluz ? reluzar(x, s) : x;
}
vec2 girar(vec2 v, float t) { float c = cos(t), s = sin(t); return vec2(c * v.x + s * v.y, c * v.y - s * v.x); }
`;
/** Solo se compila lo que se usa: `vidrio` es su tipo; `ojo`, si hay ojo de pez; `arco`, si hay arcoíris. */
export const cruda = ({ lente, vidrio, ojo, arco }) => `${COMUN}${NITIDA}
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

#if VIDRIO == 1 || VIDRIO == 2
// Vidrio con canales o esmerilado. Cada uno desvía la mirada a otro punto de la foto.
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
#else
                                                               // esmerilado: grano del vidrio y difusión
    float g = u_vidrio.y, R = max(u_tam.x, u_tam.y) * (0.003 + 0.040 * f) * w, j = azar(px * 4.0, 91u) * 6.2831853; uint s = 77u; vec3 x = vec3(0.0);
    vec2 onda = vec2(ruido(px / g, s), ruido(px / g + 57.0, s)) + 0.5 * vec2(ruido(px / g * 2.3, s), ruido(px / g * 2.3 + 31.0, s)) - 0.75;
    for (int i = 0; i < 28; i++) { float t = float(i) * 2.39996 + j, r = R * sqrt((float(i) + 0.5) / 28.0); x += desviada(px + onda * R * 0.9 + r * vec2(cos(t), sin(t)), max(paso, R * 0.30)); }
    return x / 28.0 * (1.0 + w * (0.10 * (onda.x + onda.y) + 0.035 * (azar(px / max(paso, g * 0.05), 5u) - 0.5)));
#endif
}
#endif
${vidrio > 2 ? PRISMA(vidrio) : ''}
${arco ? ARCOIRIS(vidrio > 2) : ''}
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
${arco ? '  x = conArco(x, px, paso);' : ''}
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
