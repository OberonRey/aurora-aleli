import { LOCALES } from './locales.js';

export const VERTICE = `#version 300 es
void main() {
  vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2);
  gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0);
}`;

const UTIL = `
uvec3 pcg(uvec3 v) {
  v = v * 1664525u + 1013904223u;
  v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y;
  v ^= v >> 16u;
  v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y;
  return v;
}
float azar(vec2 p, uint s) { return float(pcg(uvec3(ivec3(ivec2(floor(p)) + 65536, int(s)))).x) / 4294967295.0; }
float ruido(vec2 p, uint s) {
  vec2 f = fract(p), u = f * f * (3.0 - 2.0 * f);
  return mix(mix(azar(p, s), azar(p + vec2(1, 0), s), u.x), mix(azar(p + vec2(0, 1), s), azar(p + 1.0, s), u.x), u.y);
}
vec3 codificar(vec3 c) {
  c = clamp(c, 0.0, 1.0);
  return mix(12.92 * c, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c));
}

`;

// Del sRGB de la foto acabada al perfil del archivo. `fuera` es el color que no cabe en sRGB y sí en uno más amplio.
const PERFIL = `
uniform int u_perfil;
uniform mat3 u_aPerfil;
vec3 aPerfil(vec3 y, vec3 fuera) {
  if (u_perfil == 0) return y;
  vec3 l = clamp(y, 0.0, 1.0); l = mix(l / 12.92, pow((l + 0.055) / 1.055, vec3(2.4)), step(0.04045, l));
  if (u_perfil == 3) return l + fuera;           // para la capa siguiente: luz sin recortar
  l = max(u_aPerfil * (l + fuera), 0.0);
  return u_perfil == 1 ? codificar(l) : pow(min(l, 1.0), vec3(256.0 / 563.0));
}
`;

// Mezcla de una capa con lo que tiene debajo, en tonos visibles.
const MEZCLA = `
uniform vec4 u_mezclaCapa;   // si hay algo debajo, opacidad, modo y zona (todo, sujeto, fondo)
float luzVista(vec3 c) { return dot(c, vec3(0.2126, 0.7152, 0.0722)); }
vec3 conLuz(vec3 c, float l) {        // cambia la luz sin salirse del color posible
  c += l - luzVista(c); float a = min(c.r, min(c.g, c.b)), b = max(c.r, max(c.g, c.b));
  if (a < 0.0) c = l + (c - l) * l / max(l - a, 1e-4);
  if (b > 1.0) c = l + (c - l) * (1.0 - l) / max(b - l, 1e-4);
  return c;
}
vec3 mezclar(vec3 p, vec3 y, int modo) {
  if (modo == 1) return max(p, y);
  if (modo == 2) return min(p, y);
  if (modo == 3) return 1.0 - (1.0 - p) * (1.0 - y);
  if (modo == 4) return p * y;
  if (modo == 5) return mix(2.0 * p * y, 1.0 - 2.0 * (1.0 - p) * (1.0 - y), step(0.5, p));
  if (modo == 6) return mix(p - (1.0 - 2.0 * y) * p * (1.0 - p), p + (2.0 * y - 1.0) * (sqrt(p) - p), step(0.5, y));
  if (modo == 7) return conLuz(y, luzVista(p));
  if (modo == 8) return conLuz(p, luzVista(y));
  return y;
}
float pesoCapa(float sujeto) { return u_mezclaCapa.y * (u_mezclaCapa.w < 0.5 ? 1.0 : u_mezclaCapa.w < 1.5 ? sujeto : 1.0 - sujeto); }
`;

export const COMUN = `#version 300 es
precision highp float;
precision highp int;
${UTIL}
const float GRIS = 0.18;
const float W2 = 16.0;
const mat3 TRABAJO_A_SRGB = mat3(1.6604910, -0.1245505, -0.0181508, -0.5876411, 1.1328999, -0.1005789, -0.0728499, -0.0083494, 1.1187297);

uniform sampler2D u_foto;
uniform vec2 u_tam;        // tamaño de la foto encuadrada, en píxeles
uniform vec2 u_tamF;       // tamaño del archivo
uniform mat3 u_mapa;       // píxel encuadrado -> píxel del archivo
uniform bool u_remuestra;  // girada o corregida: interpola con más cuidado
uniform bool u_lente;
uniform vec4 u_dist;       // factor = w + z r + y r² + x r³ + u_dist4 r⁴
uniform float u_dist4;
uniform vec3 u_tcaR, u_tcaB, u_vin, u_radios;   // u_radios: distorsión, viñeteo, escala
uniform vec4 u_tonal;      // viñeta creativa (z) y preexposición (w)
uniform vec2 u_puntas;     // blancos, negros
uniform vec3 u_tonoPre;
// Color: la luz de la escena se trabaja siempre en Rec.2020 lineal.
uniform mat3 u_fotoACurva;  // foto -> espacio donde se aplica la curva de tono
uniform mat3 u_curvaATrabajo, u_trabajoACurva;
uniform bool u_lineal;      // RAW: la foto ya es luz de escena
uniform float u_base;       // RAW: exposición que iguala la vista previa de la cámara
uniform mat3 u_balance;
uniform float u_exposicion; // multiplicador
uniform float u_contraste;  // exponente
uniform bool u_camara;      // deshace la curva de cámara en vez de la reversible

vec3 curvaInversa(vec3 y) {
  // Una capa puede dar más luz que el blanco: de ahí en adelante crece en proporción, porque la curva no llega.
  if (u_camara) { vec3 c = 0.9 * min(y, 1.0); return GRIS * pow(c / (1.0 - c) / (0.162 / 0.838), vec3(1.0 / 1.7)) * max(y, 1.0); }
  return 0.5 * W2 * (y - 1.0 + sqrt((1.0 - y) * (1.0 - y) + 4.0 * y / W2));
}
vec3 curva(vec3 x) {
  if (u_camara || u_lineal) { x = pow(x / GRIS, vec3(1.7)) * (0.162 / 0.838); return x / (1.0 + x) / 0.9; }
  return x * (1.0 + x / W2) / (1.0 + x);
}

// Una capa recibe la foto acabada de la anterior, que puede llegar más pequeña de lo que mide.
float finura() { return float(textureSize(u_foto, 0).x) / u_tamF.x; }
float g_det = 0.0;         // detalle fino del punto leído: viaja en el alfa de la foto, ver DETALLE
// Lectura de la foto. Al reducir promedia cuatro muestras, para que no parpadee ni se vea blanda.
vec3 muestra(vec2 s, float paso) {
  vec2 uv = s / u_tamF;
  if (paso * finura() <= 1.0) {
    if (!u_remuestra) { vec4 t = textureLod(u_foto, uv, 0.0); g_det = t.a; return t.rgb; }
    // Catmull-Rom en cinco lecturas: gira sin emborronar
    vec2 c = floor(s - 0.5) + 0.5, f = s - c;
    vec2 w0 = f * (-0.5 + f * (1.0 - 0.5 * f)), w1 = 1.0 + f * f * (-2.5 + 1.5 * f);
    vec2 w2 = f * (0.5 + f * (2.0 - 1.5 * f)), w3 = f * f * (-0.5 + 0.5 * f), w12 = w1 + w2;
    vec2 p0 = (c - 1.0) / u_tamF, p3 = (c + 2.0) / u_tamF, p12 = (c + w2 / w12) / u_tamF;
    vec4 q = textureLod(u_foto, p12, 0.0) * w12.x * w12.y + textureLod(u_foto, vec2(p12.x, p0.y), 0.0) * w12.x * w0.y + textureLod(u_foto, vec2(p0.x, p12.y), 0.0) * w0.x * w12.y
           + textureLod(u_foto, vec2(p3.x, p12.y), 0.0) * w3.x * w12.y + textureLod(u_foto, vec2(p12.x, p3.y), 0.0) * w12.x * w3.y;
    q /= w12.x * (w12.y + w0.y + w3.y) + (w0.x + w3.x) * w12.y; g_det = q.a;
    return max(q.rgb, 0.0);
  }
  float lod = max(0.0, log2(paso * finura()) - 1.0);
  vec2 a = paso * vec2(0.125, 0.375) / u_tamF;
  vec2 b = paso * vec2(0.375, -0.125) / u_tamF;
  vec4 m = 0.25 * (textureLod(u_foto, uv + a, lod) + textureLod(u_foto, uv - a, lod) + textureLod(u_foto, uv + b, lod) + textureLod(u_foto, uv - b, lod));
  g_det = m.a; return m.rgb;
}
vec2 fuente(vec2 px) { vec3 q = u_mapa * vec3(px, 1.0); return q.xy / q.z; }
float g_luz = 1.0;         // compensa el viñeteo de la lente; lo deja preparado leer()
vec2 g_sitio;              // de qué punto del archivo ha leído
vec3 leer(vec2 px, float paso) {
  vec2 s = fuente(px);
  g_luz = 1.0; g_sitio = s;
  if (!u_lente) return muestra(s, paso);
  vec2 medio = 0.5 * u_tamF, c = (s - medio) * u_radios.z;
  float r = length(c) * u_radios.x;
  c *= u_dist.w + r * (u_dist.z + r * (u_dist.y + r * (u_dist.x + r * u_dist4)));
  g_sitio = medio + c;
  float v = dot(c, c) * u_radios.y * u_radios.y;
  g_luz = 1.0 / max(1.0 + v * (u_vin.x + v * (u_vin.y + v * u_vin.z)), 0.1);
  if (u_tcaR == vec3(1.0, 0.0, 0.0) && u_tcaB == vec3(1.0, 0.0, 0.0)) return muestra(medio + c, paso);
  r = length(c) * u_radios.x;
  vec3 y = muestra(medio + c, paso); float det = g_det;
  y.r = muestra(medio + c * (u_tcaR.x + r * (u_tcaR.y + r * u_tcaR.z)), paso).r;
  y.b = muestra(medio + c * (u_tcaB.x + r * (u_tcaB.y + r * u_tcaB.z)), paso).b;
  g_det = det; return y;
}
vec3 aEscena(vec3 foto) {
  if (u_lineal) return foto * u_base;
  return u_curvaATrabajo * curvaInversa(max(u_fotoACurva * foto, 0.0));
}
// Sitio del archivo, de 0 a 1, que cae en un punto de la foto encuadrada. Es donde viven las máscaras.
vec2 enArchivo(vec2 px) {
  vec2 s = fuente(px);
  if (u_lente) {
    vec2 medio = 0.5 * u_tamF, c = (s - medio) * u_radios.z; float r = length(c) * u_radios.x;
    s = medio + c * (u_dist.w + r * (u_dist.z + r * (u_dist.y + r * (u_dist.x + r * u_dist4))));
  }
  return s / u_tamF;
}
uniform sampler2D u_mascara;     // sujeto, halo amplio, vidrio pintado, halo pegado al cuerpo
// Con lentes, vidrios o luces añadidas, la escena llega ya calculada: aquí mismo a su tamaño, y entera en pequeño.
uniform bool u_conOptica;
uniform sampler2D u_cruda, u_crudaBaja;
vec3 ajustada(vec3 x) {
  x = max(u_balance * x, 0.0) * u_exposicion;
  if (u_puntas != vec2(0.0)) {      // blancos y negros: cambian la luz, no el color
    float e = log2(max(dot(x, vec3(0.2627, 0.6780, 0.0593)), 1e-5) / GRIS);
    x *= exp2(u_puntas.x * 1.5 * smoothstep(0.5, 3.2, e) + u_puntas.y * 2.0 * smoothstep(-1.0, -4.4, e) * smoothstep(-13.0, -8.0, e));
  }
  return u_contraste == 1.0 ? x : GRIS * pow(x / GRIS, vec3(u_contraste));
}
${LOCALES}
// Luz de la foto sin ajustes; con lentes o vidrios ya trae los de las zonas.
vec3 bruta(vec2 px, float paso) {
  if (u_conOptica) return texture(u_crudaBaja, px / u_tam).rgb;
  vec3 x = aEscena(leer(px, paso)); return x * g_luz;
}
vec3 escena(vec2 px, float paso) {
  vec3 x = bruta(px, paso);
  return ajustada(u_conOptica ? x : locales(x, g_sitio / u_tamF));
}
// Luz que llega a toda la película por igual o según la posición.
vec3 ambiente(vec3 x, vec2 px) {
  if (u_tonal.z != 0.0) {
    vec2 d = (px / u_tam - 0.5) * 2.0;
    x *= exp2(u_tonal.z * 2.4 * smoothstep(0.15, 1.9, dot(d, d)));
  }
  return x + u_tonal.w * GRIS * u_tonoPre;
}
`;

// Energía que atraviesa la emulsión y rebota en la base: solo luces altas, sobre todo rojas.
export const LUCES = `${COMUN}
uniform float u_paso;
out vec4 sale;
void main() {
  vec3 x = escena(gl_FragCoord.xy * u_paso, u_paso);
  float e = dot(x, vec3(0.60, 0.35, 0.05));
  float s = u_camara || u_lineal ? 1.8 * max(e - 0.6, 0.0) : max(e - 1.1, 0.0);   // cada escala tiene su blanco
  sale = vec4(min(s * s / (s + 0.6), 14.0), 0.0, 0.0, 1.0);
}`;

export const DESENFOQUE = `#version 300 es
precision highp float;
uniform sampler2D u_entra;
uniform vec2 u_dir;       // un píxel de destino, en uv
uniform vec2 u_pixel;     // 1 / tamaño de destino
uniform float u_sigma;
out vec4 sale;
void main() {
  vec2 uv = gl_FragCoord.xy * u_pixel;
  vec3 suma = texture(u_entra, uv).rgb;
  float peso = 1.0;
  int n = int(ceil(u_sigma * 3.0));
  for (int i = 1; i <= n; i += 2) {
    float a = float(i), b = a + 1.0;
    float wa = exp(-0.5 * a * a / (u_sigma * u_sigma));
    float wb = exp(-0.5 * b * b / (u_sigma * u_sigma));
    float w = wa + wb;
    vec2 d = u_dir * (a + wb / w);
    suma += w * (texture(u_entra, uv + d).rgb + texture(u_entra, uv - d).rgb);
    peso += 2.0 * w;
  }
  sale = vec4(suma / peso, 1.0);
}`;

export const REVELADO = `${COMUN}
uniform sampler2D u_luces, u_cerca, u_lejos;
uniform vec2 u_desp;       // píxel de salida -> píxel de la vista
uniform vec2 u_origen;     // esquina de la foto dentro del marco
uniform bool u_conTono, u_conCapa, u_conMezcla, u_limita;
uniform sampler2D u_tono;  // niveles, curvas y ruedas, una tabla por canal
uniform highp sampler3D u_lut; uniform bool u_conLut; uniform float u_fuerzaLut;
uniform sampler2D u_capa;  // marco y textos, ya dibujados al tamaño de este bloque
uniform bool u_conColor;    // vibranza, piel o primarios
uniform vec2 u_vibra;      // vibranza, tinte de sombras
uniform vec4 u_piel;       // tono, saturación, luz, igualar
uniform vec2 u_pielRef;    // tono y croma de la piel de referencia
uniform mat3 u_primarios;
uniform int u_verZona;     // zona que se enseña teñida, o -1
uniform int u_avisos;      // 1: señala lo quemado y lo negro del todo
uniform vec3 u_mezcla[8];  // por familia de color: tono, saturación y luz
// Óptica: ocurre antes de la película
uniform sampler2D u_niebla, u_rayos;
uniform vec4 u_optica;     // niebla, rayos, movimiento, resplandor
uniform vec3 u_mov;        // tipo, dirección
uniform vec3 u_tonoLuz;    // color del resplandor
uniform bool u_silueta;    // el sujeto entero se vuelve luz
uniform vec3 u_tonoNoche;  // color de la noche a su alrededor
uniform vec4 u_fuga;       // cantidad, tipo, semilla
uniform float u_paso;      // píxeles de foto por píxel de salida
uniform float u_alto;      // > 0: invierte el eje vertical (pantalla)
uniform float u_corte;     // a la izquierda se ve el original
uniform vec3 u_fondo;
${PERFIL}${MEZCLA}
uniform mat3 u_curvaASrgb;
uniform int u_trama;       // 1: difumina el paso a 8 bits

// Película con datos: tres tablas de color (negativo, luz sobre el papel, copia).
uniform highp sampler3D u_tA, u_tB, u_tC;
uniform bool u_datos, u_conPapel;
uniform vec2 u_rLuz, u_rPapel;
uniform vec3 u_dMin, u_dMax;
uniform float u_ajuste;
uniform vec3 u_filtro;           // filtros de la ampliadora
uniform vec4 u_escaner;          // negro y ganancia del escáner al cambiar de papel; (0,0,0,1) no hace nada

uniform bool u_neutra;
uniform mat3 u_sens, u_acop;
uniform vec3 u_vel, u_gamma, u_luz, u_escala, u_negro;
uniform vec2 u_pie, u_hombro;
uniform float u_papel, u_copia, u_intensidad, u_saturacion;
uniform vec2 u_negativo;   // luz de más en el negativo y copia que la compensa
uniform vec4 u_velo;       // color del velo y pasos de más o de menos
uniform float u_halo;
uniform vec3 u_grano;      // cantidad, tamaño en píxeles de foto, independencia de color
out vec4 sale;

// De luz de escena a pantalla, sin película.
vec3 aPantalla(vec3 x) { return u_curvaASrgb * curva(max(u_trabajoACurva * x, 0.0)); }

vec3 softplus(vec3 x) { return mix(log(1.0 + exp(min(x, 30.0))), x, step(30.0, x)); }

// Granos de plata: dos por celda, en un punto al azar y de tamaño desigual, así que unos se agrupan y otros dejan huecos.
// El tono es común a las tres capas; el color de cada una apenas asoma, como en una copia. Un tono por capa parece ruido de sensor.
vec4 cristales(vec2 p, uint semilla) {
  ivec2 c = ivec2(floor(p));
  vec4 s = vec4(0.0);
  for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
    ivec2 q = c + ivec2(i, j);
    uvec3 a = pcg(uvec3(uvec2(q + 65536), semilla));
    for (int n = 0; n < 2; n++) {
      uvec3 b = pcg(a + uint(n));
      vec2 d = p - vec2(q) - vec2(a.xy) / 4294967295.0;
      float u = float(a.z) / 4294967295.0, r = mix(0.62, 1.0, u), k = max(1.0 - dot(d, d) / (r * r), 0.0);
      // Los granos grandes pesan menos: si no, mandarían las manchas.
      s += k * k * (1.20 - 0.35 * r) * (vec4(vec3(b), float((b.x ^ (b.y << 7)) >> 1) * 2.0) / 2147483647.5 - 1.0);
      a = pcg(b + 71u);
    }
  }
  return s * 1.62;
}
vec3 grano(vec2 px) {
  float celda = max(u_grano.y, u_paso);
  float fuerza = u_grano.x * u_grano.y / celda;    // al alejarse, el grano se promedia
  vec4 n = 0.80 * cristales(px / celda, 7u);
  float grande = max(u_grano.y * 1.9, u_paso);
  // Girada para que las dos capas no compartan rejilla.
  n += 0.60 * (u_grano.y * 1.9 / grande) / (u_grano.y / celda) * cristales(mat2(0.8, 0.6, -0.6, 0.8) * px / grande + 91.7, 23u);
  return fuerza * (vec3(n.w) + u_grano.z * (n.xyz - dot(n.xyz, vec3(0.30, 0.59, 0.11))));
}

/** Lo que le pasa a la copia de un negativo mal expuesto: velo teñido y negros flojos con poca luz; contraste y color suaves con mucha. */
vec3 caracter(vec3 y) {
  float e = u_velo.w, l = dot(y, vec3(0.2627, 0.6780, 0.0593));
  if (e < 0.0) {
    float k = -e; y = mix(vec3(l), y, 1.0 - 0.07 * k); y = GRIS * 0.8 * pow(max(y, 1e-5) / (GRIS * 0.8), vec3(1.0 - 0.06 * k));
    return y + u_velo.rgb * 0.0125 * pow(k, 1.35) * (1.0 - smoothstep(0.0, 0.55, l));
  }
  y = GRIS * 1.5 * pow(max(y, 1e-5) / (GRIS * 1.5), vec3(1.0 - 0.10 * e)); l = dot(y, vec3(0.2627, 0.6780, 0.0593));
  return mix(vec3(l), y, 1.0 - 0.085 * e) + vec3(0.0022, 0.0030, 0.0032) * e;
}
vec3 pelicula(vec3 x, vec2 px) {
  x = max(TRABAJO_A_SRGB * x, 0.0);
  vec3 h = log2(max(u_sens * x, 1e-6) / GRIS) + u_vel;
  vec3 t = u_pie.x + u_pie.y * softplus((h - u_pie.x) / u_pie.y);
  vec3 d = u_gamma * (u_hombro.x - u_hombro.y * softplus((u_hombro.x - t) / u_hombro.y));
  if (u_grano.x > 0.0) d += grano(px) * mix(0.4, 1.0, smoothstep(-6.0, -1.0, h.g)) * mix(1.0, 0.72, smoothstep(0.3, 3.5, h.g));
  vec3 u = GRIS * exp2(u_acop * d + u_luz + u_copia + u_negativo.y);
  vec3 un = pow(u, vec3(u_papel));
  float c = pow(GRIS, u_papel) * (1.0 - GRIS) / GRIS;
  return max(u_negro + u_escala * un / (un + c), 0.0);
}

vec3 tabla(highp sampler3D t, vec3 c) {
  float n = float(textureSize(t, 0).x);
  return textureLod(t, (clamp(c, 0.0, 1.0) * (n - 1.0) + 0.5) / n, 0.0).rgb;
}
vec3 peliculaDatos(vec3 x, vec2 px) {
  vec3 luz = max(x, 0.0);
  if (!u_conPapel) luz *= exp2(u_ajuste);
  vec3 d = tabla(u_tA, (log2(luz / GRIS + 0.001953125) - u_rLuz.x) / (u_rLuz.y - u_rLuz.x));
  vec3 rel = clamp((d - u_dMin) / (u_dMax - u_dMin), 0.0, 1.0);
  if (u_grano.x > 0.0) d += grano(px) * 1.25 * sqrt(0.03 + rel * (1.12 - rel));    // se ve en los medios tonos; donde la capa se llena, los granos se tapan
  vec3 s = tabla(u_tB, (d - u_dMin) / (u_dMax - u_dMin));
  if (!u_conPapel) return 1.0 - pow(max(1.0 - s, 0.0), vec3(exp2(u_copia + u_negativo.y)));
  s = tabla(u_tC, (s + u_filtro - (u_ajuste + u_copia + u_negativo.y) * 0.30103 - u_rPapel.x) / (u_rPapel.y - u_rPapel.x));
  return max((s - u_escaner.rgb) * u_escaner.a, 0.0);
}

// Exposición larga alrededor del sujeto: lineal, zoom o giro.
vec3 movimiento(vec2 px, vec3 x) {
  float lado = max(u_tam.x, u_tam.y), largo = u_optica.z * lado;
  vec2 c = px - 0.5 * u_tam;
  vec2 d = u_mov.x < 0.5 ? u_mov.yz * largo : u_mov.x < 1.5 ? c * (largo / lado) * 2.0 : vec2(-c.y, c.x) * (largo / lado) * 2.0;
  const float N = 56.0;
  float sep = max(length(d) / N * 0.6, u_paso);     // muestras finas: las gruesas dejaban escalones a lo ancho de la estela
  float j = float(pcg(uvec3(uvec2(px * 4.0), 11u)).x) / 4294967295.0 - 0.5;
  vec3 suma = vec3(0.0); float peso = 1e-4; bool zonas = u_local.w > 0.0 && !u_conOptica;
  for (float i = 0.0; i < N; i++) {
    float t = (i + 0.5 + j) / N - 0.5;
    vec2 q = px + d * t;
    if (u_mov.x > 1.5) { float g = (largo / lado) * 2.0 * t; q = 0.5 * u_tam + mat2(cos(g), sin(g), -sin(g), cos(g)) * c; }
    q = clamp(q, vec2(0.5), u_tam - 0.5);
    float w = 1.02 - texture(u_mascara, enArchivo(q)).r;     // el sujeto no deja estela
    vec3 y = bruta(q, sep); suma += w * (zonas ? y : ajustada(y)); peso += w;
  }
  suma /= peso; g_det = 0.0; if (zonas) suma = ajustada(locales(suma, enArchivo(px)));
  return mix(suma, x, texture(u_mascara, enArchivo(px)).r);
}
// Luz que entra por el chasis. Se suma antes de la película, así que satura como en una foto velada.
vec3 fuga(vec2 px) {
  vec2 uv = px / u_tam; uint s = uint(u_fuga.z);
  float a = azar(vec2(1.0, 7.0), s), b = azar(vec2(2.0, 7.0), s), c = azar(vec2(3.0, 7.0), s);
  if (b > 0.5) uv.x = 1.0 - uv.x;
  if (c > 0.6) uv = uv.yx;
  float onda = ruido(vec2(uv.y * 2.2 + a * 40.0, 3.0), s) + 0.4 * ruido(vec2(uv.y * 7.0, 9.0 + a), s);
  vec3 y = vec3(0.0);
  if (u_fuga.y < 0.5) {                     // borde
    float d = uv.x - 0.10 * onda;
    y = vec3(9.0, 1.5, 0.12) * exp(-d * mix(6.0, 11.0, a)) + vec3(5.0, 3.6, 1.6) * exp(-d * 26.0);
  } else if (u_fuga.y < 1.5) {              // banda
    float d = abs(uv.x - mix(0.2, 0.8, a) - 0.12 * (onda - 0.6) - 0.15 * (uv.y - 0.5)) / mix(0.05, 0.13, c);
    y = vec3(4.6, 0.9, 0.18) * exp(-d * d) + vec3(1.0, 0.1, 0.35) * exp(-d * 0.7);
  } else if (u_fuga.y < 2.5) {              // destello
    vec2 q = uv - vec2(mix(-0.05, 0.15, a), mix(0.05, 0.95, c)); q.x *= u_tam.x / u_tam.y;
    float d = length(q) + 0.05 * onda;
    y = vec3(11.0, 3.0, 0.4) * exp(-d * d * 14.0) + vec3(2.4, 0.3, 0.5) * exp(-d * 3.2);
  } else {                                  // fin de rollo
    float d = (uv.x - mix(0.18, 0.42, a) - 0.05 * (onda - 0.6)) / 0.05;
    y = vec3(60.0, 40.0, 22.0) * smoothstep(0.4, -1.4, d) + vec3(9.0, 1.4, 0.1) * exp(-max(d, 0.0) * 0.55);
  }
  return y * u_fuga.x;
}

// Saturación en OKLab: cambia la intensidad del color sin mover su tono ni su luz.
// La mezcla hace lo mismo por familias de color, con transiciones suaves.
vec3 saturar(vec3 c, float s) {
  const mat3 A = mat3(0.4122214708, 0.2119034982, 0.0883024619, 0.5363325363, 0.6806995451, 0.2817188376, 0.0514459929, 0.1073969566, 0.6299787005);
  const mat3 B = mat3(0.2104542553, 1.9779984951, 0.0259040371, 0.7936177850, -2.4285922050, 0.7827717662, -0.0040720468, 0.4505937099, -0.8086757660);
  const mat3 Bi = mat3(1.0, 1.0, 1.0, 0.3963377774, -0.1055613458, -0.0894841775, 0.2158037573, -0.0638541728, -1.2914855480);
  const mat3 Ai = mat3(4.0767416621, -1.2684380046, -0.0041960863, -3.3077115913, 2.6097574011, -0.7034186147, 0.2309699292, -0.3413193965, 1.7076147010);
  if (u_conColor) {
    c = u_primarios * c;
    float y = max(dot(c, vec3(0.2126, 0.7152, 0.0722)), 0.0), t = u_vibra.y * (1.0 - smoothstep(0.0, 0.18, y));
    c *= vec3(1.0 + 0.10 * t, 1.0 - 0.16 * t, 1.0 + 0.10 * t);
  }
  vec3 lab = B * pow(max(A * c, 0.0), vec3(1.0 / 3.0));
  if (u_conColor) {
    float croma = length(lab.yz), giro = atan(lab.z, lab.y) - u_pielRef.x; giro -= 6.2831853 * floor(giro / 6.2831853 + 0.5);
    float piel = (1.0 - smoothstep(0.24, 0.52, abs(giro))) * smoothstep(0.012, 0.04, croma) * (1.0 - smoothstep(0.13, 0.19, croma)) * smoothstep(0.18, 0.34, lab.x);
    // La vibranza empuja lo apagado y respeta lo que ya es intenso y la piel.
    lab.yz *= max(0.0, 1.0 + u_vibra.x * (1.0 - smoothstep(0.03, 0.20, croma)) * (1.0 - 0.55 * piel * step(0.0, u_vibra.x)));
    if (piel > 0.0) {
      float g = piel * (u_piel.x * 0.28 - u_piel.w * 0.8 * giro), co = cos(g), si = sin(g), k = length(lab.yz);
      lab.yz = mat2(co, si, -si, co) * lab.yz * max(0.0, 1.0 + piel * (0.7 * u_piel.y + u_piel.w * 0.5 * (u_pielRef.y / max(k, 0.02) - 1.0)));
      lab.x *= 1.0 + 0.16 * piel * u_piel.z;
    }
  }
  lab.yz *= s;
  if (u_conMezcla) {
    float croma = length(lab.yz), t = fract(atan(lab.z, lab.y) / 6.2831853) * 8.0;
    int i = int(t) % 8; float f = t - floor(t); f = f * f * (3.0 - 2.0 * f);
    vec3 m = mix(u_mezcla[i], u_mezcla[(i + 1) % 8], f) * smoothstep(0.01, 0.06, croma);
    float g = m.x * 0.6, co = cos(g), si = sin(g);
    lab.yz = mat2(co, si, -si, co) * lab.yz * max(0.0, 1.0 + m.y);
    lab.x *= 1.0 + 0.35 * m.z;
  }
  vec3 l = Bi * lab;
  vec3 y = Ai * (l * l * l);
  // Un color que ya no cabe en la pantalla se acerca a su gris: cortar un solo canal lo cambiaría de tono.
  if (s > 1.0 || u_conMezcla || u_conColor) {
    float g = clamp(dot(y, vec3(0.2126, 0.7152, 0.0722)), 0.0, 1.0), t = 1.0; vec3 tope = max(c, 1.0), suelo = min(c, 0.0);
    for (int k = 0; k < 3; k++) { if (y[k] < suelo[k]) t = min(t, (g - suelo[k]) / max(g - y[k], 1e-4)); else if (y[k] > tope[k]) t = min(t, (tope[k] - g) / max(y[k] - g, 1e-4)); }
    y = g + (y - g) * clamp(t, 0.0, 1.0);
  }
  return y;
}
void main() {
  vec3 fuera = vec3(0.0);
  vec2 f = gl_FragCoord.xy;
  if (u_alto > 0.0) f.y = u_alto - f.y;
  vec2 px = (f + u_desp) * u_paso - u_origen;
  vec4 capa = u_conCapa ? texelFetch(u_capa, ivec2(gl_FragCoord.xy), 0) : vec4(0.0);
  if (px.x < 0.0 || px.y < 0.0 || px.x >= u_tam.x || px.y >= u_tam.y) { sale = vec4(aPerfil(u_fondo * (1.0 - capa.a) + capa.rgb, vec3(0.0)), 1.0); return; }

  if (u_limita) { vec2 s = fuente(px); if (s.x < 0.0 || s.y < 0.0 || s.x > u_tamF.x || s.y > u_tamF.y) { sale = vec4(aPerfil(u_fondo, vec3(0.0)), 0.0); return; } }
  vec3 y;
  if (f.x >= u_corte) {
    vec3 x = u_conOptica ? ajustada(texelFetch(u_cruda, ivec2(gl_FragCoord.xy), 0).rgb) : escena(px, u_paso);
    if (u_optica.z > 0.0) x = movimiento(px, x);
    if (u_optica.x > 0.0) x = mix(x, texture(u_niebla, px / u_tam).rgb, 0.30 * u_optica.x) + 0.30 * u_optica.x * max(texture(u_niebla, px / u_tam).rgb - 0.25, 0.0);
    if (u_optica.w > 0.0) {                   // el sujeto se enciende y la escena cae a la noche
      vec4 m = texture(u_mascara, enArchivo(px));
      vec3 noche = dot(x, vec3(0.26, 0.68, 0.06)) * u_tonoLuz * 0.10 + x * 0.035;
      vec3 y = mix(noche + u_tonoLuz * m.g * m.g * 0.85, x * mix(vec3(1.0), u_tonoLuz, 0.25) * 1.5 + u_tonoLuz * 0.05, m.r);
      if (u_silueta) {                        // la luz nace dentro del cuerpo, se derrama por el borde y alumbra lo que tiene cerca
        float l = dot(x, vec3(0.26, 0.68, 0.06)), s = smoothstep(0.0, 1.0, 0.4 * m.r + 0.6 * m.a), c = u_optica.w;
        vec3 halo = mix(u_tonoLuz, vec3(1.05), 0.35 + 0.65 * s);
        // La noche cae por pasos de luz: a media cantidad ya es media noche.
        y = pow(max(x, vec3(1e-5)), vec3(1.0 - c)) * pow(max(mix(vec3(l), x, 0.55) * u_tonoNoche * (0.55 + 0.45 * smoothstep(0.0, 0.5, l)), vec3(1e-5)), vec3(c));
        y += c * u_tonoLuz * m.g * (0.5 * x + 0.07 * m.g);
        y = mix(y, halo * 6.0, c * pow(s, 2.3)) + c * halo * 2.3 * pow(m.a, 1.45);
      }
      x = u_silueta ? y : mix(x, y, u_optica.w);
    }
    if (u_optica.y > 0.0) { vec3 r = texture(u_rayos, px / u_tam).rgb; x += u_optica.y * r / (1.0 + 0.55 * max(r.r, max(r.g, r.b))); }   // un destello se apaga poco a poco, sin cortarse de golpe
    x = ambiente(x, px);
    if (u_fuga.x > 0.0) x += fuga(px);
    if (u_halo > 0.0) {
      vec2 uv = px / u_tam;
      float aqui = texture(u_luces, uv).r;
      float cerca = max(texture(u_cerca, uv).r - aqui, 0.0);
      float lejos = max(texture(u_lejos, uv).r - aqui, 0.0);
      x += u_halo * (cerca * vec3(1.0, 0.27, 0.05) + lejos * vec3(0.85, 0.13, 0.02));
    }
    vec3 limpia = aPantalla(x * exp2(u_copia));
    if (u_perfil != 0) fuera = (limpia - clamp(limpia, 0.0, 1.0)) * (u_neutra ? 1.0 : 1.0 - u_intensidad) * min(u_saturacion, 1.0) * (u_conLut ? 1.0 - u_fuerzaLut : 1.0);
    if (u_neutra) y = limpia;
    else { vec3 f = u_datos ? peliculaDatos(x * u_negativo.x, px) : pelicula(x * u_negativo.x, px); if (u_velo.w != 0.0) f = caracter(f); y = mix(limpia, f, u_intensidad); }
    if (u_saturacion != 1.0 || u_conMezcla || u_conColor) y = saturar(y, u_saturacion);
    y = codificar(y);
    // Grano sin película: más vivo en los medios tonos, como en una copia.
    if (u_neutra && u_grano.x > 0.0) { float l = dot(y, vec3(0.2126, 0.7152, 0.0722)); y = clamp(y - grano(px) * (0.30 + 2.8 * l * (1.0 - l)), 0.0, 1.0); }
    if (u_conTono) {
      vec3 t = (y * 1023.0 + 0.5) / 1024.0;
      y = vec3(texture(u_tono, vec2(t.r, 0.5)).r, texture(u_tono, vec2(t.g, 0.5)).g, texture(u_tono, vec2(t.b, 0.5)).b);
      // Curva de luz: mueve la claridad y deja quieto el color. Lo que se sale tiende al blanco.
      float l = dot(y, vec3(0.2126, 0.7152, 0.0722)), n = texture(u_tono, vec2((clamp(l, 0.0, 1.0) * 1023.0 + 0.5) / 1024.0, 0.5)).a;
      if (abs(n - l) > 1e-4) { y = l > 1e-4 ? y * (n / l) : vec3(n); float m = max(y.r, max(y.g, y.b)); if (m > 1.0) y = n + (y - n) * min(1.0, (1.0 - n) / max(m - n, 1e-4)); }
    }
    if (u_conLut) { float n = float(textureSize(u_lut, 0).x); y = mix(y, texture(u_lut, (clamp(y, 0.0, 1.0) * (n - 1.0) + 0.5) / n).rgb, u_fuerzaLut); }
    if (u_mezclaCapa.x > 0.0) {
      vec3 q = leer(px, u_paso); if (u_limita && g_det < 0.5) { sale = vec4(aPerfil(u_fondo, vec3(0.0)), 0.0); return; }
      vec3 p = codificar(q); float m = pesoCapa(texture(u_mascara, px / u_tam).r);
      y = mix(p, mezclar(p, y, int(u_mezclaCapa.z)), m); fuera = mix(q - clamp(q, 0.0, 1.0), fuera, m);
    }
  } else {
    vec3 foto = leer(px, u_paso);
    y = codificar(u_lineal ? aPantalla(aEscena(foto)) : u_curvaASrgb * u_fotoACurva * foto);
  }
  if (u_trama == 1) {
    uvec3 r = pcg(uvec3(uvec2(px * 8.0 + 32.0), 5u)), q = pcg(r);
    y += (vec3(r) - vec3(q)) / 4294967295.0 / 255.0;
  }
  if (u_avisos == 1) {
    float a = max(y.r, max(y.g, y.b));
    if (a > 0.9965) y = vec3(1.0, 0.24, 0.16); else if (a < 0.0045) y = vec3(0.20, 0.42, 1.0);
  }
  if (u_verZona >= 0 && f.x >= u_corte) {
    vec2 s = enArchivo(px); vec3 x = bruta(px, u_paso); vec4 b = textureLod(u_locales, vec3(s, 0.0), 0.0); float l = dot(x, LUMA);
    float m = enZona(u_verZona, s, textureLod(u_locales, vec3(s, u_verZona < 4 ? 1.0 : 2.0), 0.0)[u_verZona % 4], luzDe(l), b.w - b.x, tinteDe(x, l));
    y = mix(y, vec3(0.96, 0.16, 0.20) * (0.35 + 0.65 * dot(y, vec3(0.2126, 0.7152, 0.0722))), 0.72 * m);
  }
  sale = vec4(aPerfil(y * (1.0 - capa.a) + capa.rgb, fuera * (1.0 - capa.a)), 1.0);
}`;

// Máscara del archivo vista a través del encuadre.
export const MASCARA = `${COMUN}
uniform float u_paso;
out vec4 sale;
void main() { sale = texture(u_mascara, enArchivo(gl_FragCoord.xy * u_paso)); }`;

// ---- Zonas: luz, su cuadrado y el canal más oscuro, a tamaño de rejilla. También sirve de cuentagotas ----
export const REJILLA = `${COMUN}
uniform vec2 u_rejilla, u_punto;
uniform int u_modo;        // 0: rejilla; 1: color reducido; 2: luz y tinte de un punto
out vec4 sale;
void main() {
  vec2 uv = u_modo == 2 ? u_punto : gl_FragCoord.xy / u_rejilla, a = 0.25 / u_rejilla; float lod = max(0.0, log2(float(textureSize(u_foto, 0).x) / u_rejilla.x) - 1.0);
  vec3 x = aEscena(0.25 * (textureLod(u_foto, uv + a, lod).rgb + textureLod(u_foto, uv - a, lod).rgb + textureLod(u_foto, uv + vec2(a.x, -a.y), lod).rgb + textureLod(u_foto, uv + vec2(-a.x, a.y), lod).rgb));
  float l = dot(x, LUMA), v = luzDe(l);
  if (u_modo == 1) sale = vec4(x, 1.0);
  else if (u_modo == 2) sale = vec4(v, tinteDe(x, l), 1.0);
  else { vec3 q = x / u_aire; sale = vec4(v, v * v, clamp(min(q.r, min(q.g, q.b)), 0.0, 1.0), 1.0); }
}`;

// ---- Óptica: luz de escena reducida, puntos brillantes y rayos ----
export const ESCENA = `${COMUN}
uniform float u_paso;
uniform bool u_puntos;
uniform sampler2D u_lejos;
out vec4 sale;
void main() {
  vec2 px = gl_FragCoord.xy * u_paso;
  vec3 x = min(escena(px, u_paso), 40.0);
  if (u_puntos) {        // solo focos pequeños: un cielo blanco no da rayos
    float l = max(x.r, max(x.g, x.b));
    float techo = u_camara || u_lineal ? 0.75 : 1.6;
    x *= max(l - techo, 0.0) / max(l, 1e-4);
    x *= 1.0 - smoothstep(0.05, 0.45, texture(u_lejos, px / u_tam).r);
  }
  sale = vec4(x, 1.0);
}`;
// Un brazo de la estrella en tres pasadas: 4, 16 y 64 muestras de alcance.
export const RAYO = `#version 300 es
precision highp float;
uniform sampler2D u_entra;
uniform vec2 u_pixel, u_dir;
uniform float u_salto, u_caida;
uniform vec3 u_peso;
out vec4 sale;
void main() {
  vec2 uv = gl_FragCoord.xy * u_pixel;
  vec3 y = vec3(0.0);
  for (float i = 0.0; i < 4.0; i++) y += pow(u_caida, i * u_salto) * texture(u_entra, uv - u_dir * u_pixel * i * u_salto).rgb;
  sale = vec4(y * u_peso, 1.0);
}`;

// ---- Arreglos sobre el archivo: ruido, manchas y retrato ----
export const PREVIO = `#version 300 es
precision highp float;
precision highp int;
uniform sampler2D u_foto, u_mascara, u_fina, u_ancha, u_limpia;
uniform vec2 u_ia;           // cantidad, y 1 si la versión limpia es de media resolución
uniform vec2 u_tamF;
uniform float u_escala;     // exposición de partida, para trabajar en tonos visibles
uniform vec2 u_detalle;     // ruido de luz y ruido de color
uniform vec4 u_retrato;     // piel, ojos, cejas, labios
uniform vec3 u_labios;
uniform int u_nManchas;
uniform vec3 u_manchas[48]; // centro y radio
uniform vec2 u_parches[48]; // de dónde se copia
out vec4 sale;
vec3 ver(vec3 c) { return pow(max(c * u_escala, 0.0), vec3(1.0 / 2.2)); }
vec3 luz(vec3 c) { return pow(max(c, 0.0), vec3(2.2)) / u_escala; }
vec3 pun(vec2 p) {
  vec2 uv = p / u_tamF; vec3 c = ver(textureLod(u_foto, uv, 0.0).rgb);
  if (u_ia.x <= 0.0) return c;
  vec3 l = texture(u_limpia, uv).rgb;
  if (u_ia.y > 1.5) return mix(c, ver(l), u_ia.x);   // RAW limpio: misma luz que la foto, sin recortar
  if (u_ia.y > 0.5) { vec3 d = c - ver(textureLod(u_foto, uv, 1.0).rgb); float m = max(abs(d.r), max(abs(d.g), abs(d.b))); float t = mix(0.10, 0.035, smoothstep(0.08, 0.40, dot(l, vec3(0.3, 0.6, 0.1)))); l += d * smoothstep(t, t + 0.085, m); }   // solo vuelve el detalle que supera al ruido
  float alto = max(c.r, max(c.g, c.b));
  return mix(c, l, u_ia.x * (1.0 - smoothstep(0.93, 1.0, alto)));
}
float Y(vec3 c) { return dot(c, vec3(0.2627, 0.6780, 0.0593)); }
void main() {
  vec2 p = gl_FragCoord.xy, uv = p / u_tamF;
  vec3 c = pun(p);
  if (u_detalle.x > 0.0 || u_detalle.y > 0.0) {
    float s = 0.02 + 0.10 * u_detalle.x, y0 = Y(textureLod(u_foto, uv, 1.0).rgb);
    y0 = pow(max(y0 * u_escala, 0.0), 1.0 / 2.2);
    vec4 l = vec4(0.0), k = vec4(0.0);
    for (int j = -3; j <= 3; j++) for (int i = -3; i <= 3; i++) {
      vec2 d = vec2(i, j); vec3 q = pun(p + d); float dy = (Y(q) - y0) / s;
      float w = exp(-dot(d, d) / 7.0 - dy * dy); l += w * vec4(q, 1.0);
    }
    for (int j = -2; j <= 2; j++) for (int i = -2; i <= 2; i++) {        // el ruido de color es más ancho
      vec2 d = vec2(i, j); vec3 q = ver(textureLod(u_foto, uv + d * 3.0 / u_tamF, 1.6).rgb); float dy = (Y(q) - y0) / 0.12;
      float w = exp(-dot(d, d) / 4.0 - dy * dy); k += w * vec4(q, 1.0);
    }
    l /= l.a; k /= k.a;
    float yy = mix(Y(c), Y(l.rgb), min(1.0, u_detalle.x * 1.6));
    vec3 cro = mix(c - Y(c), k.rgb - Y(k.rgb), min(1.0, u_detalle.y * 1.4));
    c = yy + cro;
  }
  for (int i = 0; i < u_nManchas; i++) {
    vec3 m = u_manchas[i]; float r = length(p - m.xy) / m.z;
    if (r >= 1.0) continue;
    // Copia la textura de al lado y conserva el tono que rodea a la mancha.
    vec3 aqui = vec3(0.0), alli = vec3(0.0);
    float lod = max(0.0, log2(m.z * 0.35));
    for (int k = 0; k < 12; k++) {
      vec2 d = m.z * 1.25 * vec2(cos(float(k) * 0.5236), sin(float(k) * 0.5236));
      float w = 1.0 / (0.2 + length(p - m.xy - d) / m.z);
      aqui += w * ver(textureLod(u_foto, (m.xy + d) / u_tamF, lod).rgb); alli += w * ver(textureLod(u_foto, (u_parches[i] + d) / u_tamF, lod).rgb);
      if (k == 11) { float t = 0.0; for (int q = 0; q < 12; q++) t += 1.0 / (0.2 + length(p - m.xy - m.z * 1.25 * vec2(cos(float(q) * 0.5236), sin(float(q) * 0.5236))) / m.z); aqui /= t; alli /= t; }
    }
    c = mix(c, pun(p - m.xy + u_parches[i]) + aqui - alli, smoothstep(1.0, 0.72, r));
  }
  if (u_retrato != vec4(0.0)) {
    vec4 m = texture(u_mascara, uv);          // piel, ojos, cejas, labios
    vec3 f = texture(u_fina, uv).rgb, a = texture(u_ancha, uv).rgb;
    float piel = m.r * u_retrato.x * (1.0 - m.g) * (1.0 - m.b) * (1.0 - m.a);
    vec3 banda = f - a;                       // manchas y rojeces: ni poro ni volumen
    float roce = smoothstep(0.16, 0.05, length(banda));       // respeta el borde de la nariz o el pelo
    c -= piel * roce * (0.85 * banda + 0.25 * min(c - f, 0.0));
    float ojo = m.g * u_retrato.y;
    if (ojo > 0.0) { float y = Y(c); c = c + ojo * (0.10 * smoothstep(0.12, 0.55, y) + 0.45 * (c - f)); c = mix(c, vec3(Y(c)), 0.22 * ojo * smoothstep(0.35, 0.7, y)); }
    float ceja = m.b * u_retrato.z;
    if (ceja > 0.0) c *= 1.0 - ceja * 0.42 * smoothstep(0.06, -0.10, Y(c) - Y(a));
    float labio = m.a * u_retrato.w;
    if (labio > 0.0) { vec3 tinta = u_labios / max(u_labios.r, max(u_labios.g, u_labios.b)); float fondo = 0.62 + 0.38 * Y(u_labios); c = mix(c, c * pow(tinta, vec3(0.72)) * fondo + 0.25 * max(c - f, 0.0), labio * 0.8); }   // pigmento: oscurece y tiñe, conserva el brillo
  }
  sale = vec4(luz(c), 0.0);
}`;

// ---- Nitidez: el detalle fino se mide una vez, ya sin ruido, y queda en el alfa de la foto. Cuánto se aplica se decide al revelar ----
const DETALLE = `#version 300 es
precision highp float;
uniform sampler2D u_foto;
uniform vec2 u_tamF;
uniform float u_escala, u_radio, u_desde;   // u_desde: primera fila de esta franja
out vec4 sale;
`;
/** Por filas: luz visible, su desenfoque horizontal y cuánto borde hay alrededor. */
export const DETALLE_H = `${DETALLE}
float Y(vec2 p, float lod) { return pow(max(dot(textureLod(u_foto, p / u_tamF, lod).rgb, vec3(0.2627, 0.6780, 0.0593)) * u_escala, 0.0), 1.0 / 2.2); }
void main() {
  vec2 p = gl_FragCoord.xy + vec2(0.0, u_desde); float y = Y(p, 0.0), s = y, w = 1.0, e = 0.0;
  for (float i = 1.0; i <= ceil(u_radio * 2.5); i++) { float k = exp(-0.5 * i * i / (u_radio * u_radio)); s += k * (Y(p + vec2(i, 0), 0.0) + Y(p - vec2(i, 0), 0.0)); w += 2.0 * k; }
  for (int i = 0; i < 4; i++) { float t = float(i) * 0.7853982; vec2 d = 3.2 * vec2(cos(t), sin(t)); e = max(e, abs(Y(p + d, 1.6) - Y(p - d, 1.6))); }
  sale = vec4(y, s / w, e, 1.0);
}`;
/** Por columnas: lo que sobresale de su entorno, en proporción a su luz. Solo escribe el alfa. */
export const DETALLE_V = `${DETALLE}
uniform float u_lisas;       // cuánto se protege lo que no tiene borde, de 0 a 1
void main() {
  ivec2 p = ivec2(gl_FragCoord.xy - vec2(0.0, u_desde)); int alto = textureSize(u_foto, 0).y - 1; vec3 c = texelFetch(u_foto, p, 0).rgb; float s = c.g, w = 1.0, e = c.b;
  for (int i = 1; i <= int(ceil(u_radio * 2.5)); i++) { float k = exp(-0.5 * float(i * i) / (u_radio * u_radio)); s += k * (texelFetch(u_foto, ivec2(p.x, min(p.y + i, alto)), 0).g + texelFetch(u_foto, ivec2(p.x, max(p.y - i, 0)), 0).g); w += 2.0 * k; }
  float d = c.r - s / w; d = sign(d) * max(abs(d) - 0.003, 0.0); d /= 1.0 + 3.0 * abs(d);      // ni ruido ni halos
  float desde = 0.11 * u_lisas * u_lisas, m = mix(1.0, smoothstep(desde * 0.5, desde + 0.015 + 0.10 * u_lisas, e), smoothstep(0.0, 0.2, u_lisas));
  sale = vec4(0.0, 0.0, 0.0, clamp(d / max(c.r, 0.06), -0.6, 0.6) * m);
}`;

// ---- Nitidez de salida: sobre la foto acabada, a su tamaño final ----
export const SALIDA = `#version 300 es
precision highp float;
precision highp int;
${UTIL}
uniform sampler2D u_foto;
uniform ivec4 u_limites;     // primer y último punto de este bloque que son foto
uniform ivec2 u_margen, u_sitio;
uniform vec2 u_nit;          // radio y cantidad
uniform bool u_trama;
out vec4 sale;
vec3 en(ivec2 p) { return texelFetch(u_foto, clamp(p, u_limites.xy, u_limites.zw), 0).rgb; }
const vec3 L = vec3(0.2126, 0.7152, 0.0722);
void main() {
  ivec2 p = ivec2(gl_FragCoord.xy) + u_margen; vec3 c = en(p); float y = dot(c, L), s = 0.0, w = 0.0, lo = 1.0, hi = 0.0;
  for (int j = -3; j <= 3; j++) for (int i = -3; i <= 3; i++) {
    float v = dot(en(p + ivec2(i, j)), L), k = exp(-0.5 * float(i * i + j * j) / (u_nit.x * u_nit.x)); s += k * v; w += k;
    if (i * i + j * j <= 2) { lo = min(lo, v); hi = max(hi, v); }
  }
  float d = y - s / w; d = sign(d) * max(abs(d) - 0.002, 0.0) * smoothstep(0.012, 0.07, hi - lo);      // el ruido de un fondo liso se queda como está
  c += clamp(y + u_nit.y * d, lo - 0.02 - 0.06 * u_nit.y * (hi - lo), hi + 0.02 + 0.06 * u_nit.y * (hi - lo)) - y;   // el borde se marca sin dejar cerco
  if (u_trama) { uvec3 r = pcg(uvec3(uvec2(ivec2(gl_FragCoord.xy) + u_sitio), 5u)), q = pcg(r); c += (vec3(r) - vec3(q)) / 4294967295.0 / 255.0; }
  sale = vec4(clamp(c, 0.0, 1.0), 1.0);
}`;

// ---- Efectos de cámara: parten de la foto ya revelada, a la resolución de cada aparato ----
export const EFECTO = `#version 300 es
precision highp float;
precision highp int;
${UTIL}
uniform sampler2D u_baja, u_capa;
uniform vec2 u_tam, u_origen, u_desp, u_tamB;
uniform float u_paso, u_alto, u_fuerza;
uniform vec3 u_fondo;
${PERFIL}${MEZCLA}
uniform sampler2D u_foto, u_mascara;
uniform bool u_conCapa;
uniform int u_tipo, u_trama, u_modelo;
uniform float u_semilla;
out vec4 sale;
uint S() { return uint(u_semilla) + 3u; }
vec3 B(vec2 p) { return texture(u_baja, p / u_tamB).rgb; }
float Y(vec3 c) { return dot(c, vec3(0.299, 0.587, 0.114)); }
vec3 yiq(vec3 c) { return vec3(Y(c), dot(c, vec3(0.596, -0.274, -0.322)), dot(c, vec3(0.211, -0.523, 0.312))); }
vec3 rgb(vec3 y) { return vec3(y.x + 0.956 * y.y + 0.621 * y.z, y.x - 0.272 * y.y - 0.647 * y.z, y.x - 1.106 * y.y + 1.703 * y.z); }

vec3 vhs(vec2 p) {
  float l = floor(p.y), n = azar(vec2(l, 3.0), S());
  float salto = (ruido(vec2(l * 0.045, 1.0), S()) - 0.5) * 2.2 + (n - 0.5) * 0.9;
  float pie = smoothstep(u_tamB.y - 11.0, u_tamB.y - 3.0, l);
  salto += pie * (18.0 + 26.0 * azar(vec2(l, 5.0), S()));                 // cambio de cabezal
  float pista = exp(-pow((l - u_tamB.y * mix(0.15, 0.8, azar(vec2(9.0, 9.0), S()))) / 5.0, 2.0));
  salto += pista * 9.0 * (azar(vec2(l, 8.0), S()) - 0.3);
  vec2 q = vec2(p.x + salto, l + 0.5);
  float y = 0.0, w = 0.0; vec2 c = vec2(0.0); float wc = 0.0;
  for (float i = -3.0; i <= 3.0; i++) { float k = exp(-i * i / 2.6); y += k * Y(B(q + vec2(i * 0.75, 0.0))); w += k; }
  for (float i = -7.0; i <= 7.0; i++) { float k = exp(-i * i / 26.0); c += k * yiq(B(q + vec2(i * 1.7 - 5.0, 1.5))).yz; wc += k; }
  y /= w; c /= wc;
  y += 0.38 * (y - Y(B(q - vec2(3.2, 0.0))));                             // filo eléctrico
  y = 0.045 + y * 0.93 + 0.055 * (azar(vec2(p.x * 0.7, l), S() + 1u) - 0.5) + pista * 0.5 * step(0.86, azar(vec2(floor(p.x / 9.0), l), S()));
  c = c * 1.22 + 0.030 * (vec2(ruido(vec2(p.x * 0.05, l * 0.6), S() + 2u), ruido(vec2(p.x * 0.05, l * 0.6), S() + 4u)) - 0.5);
  y *= 0.94 + 0.06 * step(0.5, fract(p.y));
  return rgb(vec3(y, c)) + pie * 0.35 * azar(vec2(p.x * 0.5, l), S());
}
vec3 super8(vec2 p) {
  vec3 c = vec3(0.0); float w = 0.0;
  for (float j = -2.0; j <= 2.0; j++) for (float i = -2.0; i <= 2.0; i++) { float k = exp(-(i * i + j * j) / 2.5); c += k * B(p + vec2(i, j) * 1.15); w += k; }
  c /= w;
  vec2 d = p / u_tamB - 0.5;
  c = pow(c, vec3(0.94, 1.0, 1.10)) * vec3(1.05, 0.99, 0.86) + vec3(0.035, 0.018, 0.012);
  c *= 1.0 - 0.95 * smoothstep(0.10, 0.62, dot(d, d) * 1.35);
  float comun = ruido(p * 0.62, S()); vec3 g = mix(vec3(comun), vec3(comun, ruido(p * 0.62 + 40.0, S()), ruido(p * 0.62 + 80.0, S())), 0.18) + 0.6 * ruido(mat2(0.8, 0.6, -0.6, 0.8) * p * 0.3, S() + 5u) - 0.8;
  c += g * 0.20 * (0.35 + Y(c)) * (1.15 - Y(c));
  for (int i = 0; i < 3; i++) {                                           // rayas de proyector
    float x = azar(vec2(i, 2), S()) * u_tamB.x + 5.0 * ruido(vec2(p.y * 0.008, i), S());
    c += 0.24 * smoothstep(1.3, 0.2, abs(p.x - x)) * step(0.45, ruido(vec2(p.y * 0.02, float(i) * 7.0), S()));
  }
  for (int i = 0; i < 14; i++) {                                          // motas
    vec2 q = vec2(azar(vec2(i, 11), S()), azar(vec2(i, 12), S())) * u_tamB; float r = 1.0 + 3.5 * pow(azar(vec2(i, 13), S()), 3.0);
    vec2 e = p - q; e.x += 2.0 * sin(e.y * 0.6 + float(i));
    c = mix(c, vec3(i % 3 == 0 ? 0.92 : 0.03), 0.8 * smoothstep(r + 0.8, r - 0.6, length(e * vec2(1.0, 0.5 + azar(vec2(i, 14), S())))));
  }
  return c;
}
vec3 digicam(vec2 p) {
  bool vieja = u_modelo == 2001, nueva = u_modelo == 2007; float suave = vieja ? 1.9 : nueva ? 1.1 : 1.4;
  vec3 c = B(p), v = 0.25 * (B(p + vec2(suave, 0)) + B(p - vec2(suave, 0)) + B(p + vec2(0, suave)) + B(p - vec2(0, suave)));
  float y = Y(c) + (vieja ? 1.7 : nueva ? 0.8 : 1.15) * (Y(c) - Y(v));                                  // enfoque excesivo de fábrica
  vec2 b = floor(p / 8.0) * 8.0 + 4.0;                                    // color por bloques, como un JPG apretado
  vec3 k = 0.25 * (B(b + vec2(-2, -2)) + B(b + vec2(2, -2)) + B(b + vec2(-2, 2)) + B(b + vec2(2, 2)));
  vec2 cro = mix(yiq(v).yz, yiq(k).yz, vieja ? 0.85 : nueva ? 0.3 : 0.55) * (vieja ? 1.08 : nueva ? 1.42 : 1.28);
  y = vieja ? smoothstep(-0.05, 0.84, y) : nueva ? smoothstep(0.0, 0.95, y) : smoothstep(-0.03, 0.93, y);
  float borde = max(0.0, Y(B(p + vec2(3.0, 0))) - Y(c)) + max(0.0, Y(B(p - vec2(3.0, 0))) - Y(c));
  c = rgb(vec3(y, cro)) + borde * vec3(0.10, -0.06, 0.24) * smoothstep(0.6, 1.0, max(Y(B(p + vec2(3.0, 0))), Y(B(p - vec2(3.0, 0)))));
  c += (vec3(azar(p, S()), azar(p + 99.0, S()), azar(p + 199.0, S())) - 0.5) * (vieja ? 0.13 : nueva ? 0.045 : 0.085) * (1.0 - 0.75 * y);
  if (vieja) {                                                            // el sensor se desborda: columnas de luz bajo lo quemado
    float col = floor(p.x) + 0.5, q = 0.0; for (int i = 0; i < 40; i++) q += smoothstep(0.93, 1.0, Y(B(vec2(col, (float(i) + 0.5) / 40.0 * u_tamB.y))));
    c += vec3(0.62, 0.42, 0.78) * 0.34 * smoothstep(0.5, 9.0, q) * smoothstep(0.75, 0.2, y); c *= vec3(1.04, 1.0, 0.95); c = max(c, vec3(0.02, 0.022, 0.03));
  }
  return c * (nueva ? vec3(1.02, 1.0, 1.0) : vec3(0.985, 1.0, 1.035));
}
// Siete colores por paleta, de lo frío a lo caliente.
const vec3 P[49] = vec3[49](
  vec3(0.02, 0.0, 0.10), vec3(0.20, 0.02, 0.45), vec3(0.62, 0.05, 0.55), vec3(0.93, 0.26, 0.20), vec3(0.99, 0.60, 0.06), vec3(1.0, 0.90, 0.30), vec3(1.0, 1.0, 0.94),
  vec3(0.03), vec3(0.17), vec3(0.33), vec3(0.50), vec3(0.67), vec3(0.84), vec3(1.0),
  vec3(0.98), vec3(0.83), vec3(0.67), vec3(0.50), vec3(0.33), vec3(0.17), vec3(0.03),
  vec3(0.06, 0.02, 0.30), vec3(0.05, 0.25, 0.85), vec3(0.0, 0.70, 0.85), vec3(0.10, 0.80, 0.25), vec3(0.95, 0.90, 0.10), vec3(0.96, 0.40, 0.05), vec3(0.85, 0.05, 0.08),
  vec3(0.02, 0.03, 0.12), vec3(0.03, 0.14, 0.42), vec3(0.06, 0.38, 0.72), vec3(0.30, 0.68, 0.88), vec3(0.72, 0.90, 0.95), vec3(0.98, 0.84, 0.50), vec3(1.0, 0.62, 0.16),
  vec3(0.02, 0.02, 0.04), vec3(0.10, 0.12, 0.20), vec3(0.36, 0.04, 0.10), vec3(0.72, 0.08, 0.05), vec3(0.96, 0.33, 0.02), vec3(1.0, 0.72, 0.14), vec3(1.0, 0.97, 0.78),
  vec3(0.0, 0.03, 0.01), vec3(0.01, 0.12, 0.05), vec3(0.03, 0.27, 0.10), vec3(0.08, 0.46, 0.17), vec3(0.22, 0.68, 0.28), vec3(0.50, 0.88, 0.46), vec3(0.88, 1.0, 0.80));
vec3 termica(vec2 p) {
  vec3 c = vec3(0.0); float w = 0.0;
  for (float j = -2.0; j <= 2.0; j++) for (float i = -2.0; i <= 2.0; i++) { float k = exp(-(i * i + j * j) / 2.0); c += k * B(p + vec2(i, j)); w += k; }
  c /= w;
  float t = clamp(0.62 * Y(c) + 0.55 * max(c.r - c.b, 0.0) + 0.05 + 0.02 * (azar(p, S()) - 0.5), 0.0, 1.0);
  float q = t * 6.0; int i = int(min(q, 5.0)), b = max(u_modelo, 0) * 7;
  return mix(P[b + i], P[b + i + 1], q - float(i));
}
void main() {
  vec2 f = gl_FragCoord.xy;
  if (u_alto > 0.0) f.y = u_alto - f.y;
  vec2 px = (f + u_desp) * u_paso - u_origen;
  vec4 capa = u_conCapa ? texelFetch(u_capa, ivec2(gl_FragCoord.xy), 0) : vec4(0.0);
  vec3 y = u_fondo;
  if (px.x >= 0.0 && px.y >= 0.0 && px.x < u_tam.x && px.y < u_tam.y) {
    vec2 p = px / u_tam * u_tamB;
    vec3 e = u_tipo == 1 ? vhs(p) : u_tipo == 2 ? super8(p) : u_tipo == 3 ? digicam(p) : termica(p);
    y = clamp(mix(B(p), e, u_fuerza), 0.0, 1.0);
    if (u_mezclaCapa.x > 0.0) { vec2 uv = px / u_tam; vec3 q = codificar(texture(u_foto, uv).rgb); y = mix(q, mezclar(q, y, int(u_mezclaCapa.z)), pesoCapa(texture(u_mascara, uv).r)); }
    if (u_trama == 1) { uvec3 r = pcg(uvec3(uvec2(px * 8.0 + 32.0), 5u)), q = pcg(r); y += (vec3(r) - vec3(q)) / 4294967295.0 / 255.0; }
  }
  sale = vec4(aPerfil(y * (1.0 - capa.a) + capa.rgb, vec3(0.0)), 1.0);
}`;

// Copia reducida en tonos visibles, para separar poro, mancha y volumen.
export const COPIA = `#version 300 es
precision highp float;
uniform sampler2D u_foto;
uniform vec2 u_pixel;
uniform float u_lod, u_escala;
out vec4 sale;
void main() { sale = vec4(pow(max(textureLod(u_foto, gl_FragCoord.xy * u_pixel, u_lod).rgb * u_escala, 0.0), vec3(1.0 / 2.2)), 1.0); }`;

// Trozo de la foto en tonos visibles, para el modelo de ruido, y su vuelta a la tarjeta gráfica.
export const TROZO = `#version 300 es
precision highp float;
uniform sampler2D u_foto;
uniform vec2 u_pixel, u_desp;
uniform float u_lod, u_escala;
out vec4 sale;
void main() { sale = vec4(clamp(pow(max(textureLod(u_foto, (gl_FragCoord.xy + u_desp) * u_pixel, u_lod).rgb * u_escala, 0.0), vec3(1.0 / 2.2)), 0.0, 1.0), 1.0); }`;
export const PEGAR = `#version 300 es
precision highp float;
uniform sampler2D u_foto;
uniform vec2 u_desp;
out vec4 sale;
float r(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }
void main() { sale = vec4(texelFetch(u_foto, ivec2(gl_FragCoord.xy - u_desp), 0).rgb + (r(gl_FragCoord.xy) - 0.5) / 1023.0, 1.0); }`;
