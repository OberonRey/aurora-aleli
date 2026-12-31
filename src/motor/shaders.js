export const VERTICE = `#version 300 es
void main() {
  vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2);
  gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0);
}`;

const COMUN = `#version 300 es
precision highp float;
precision highp int;
const float GRIS = 0.18;
const float W2 = 16.0;

uniform sampler2D u_foto;
uniform vec2 u_tam;        // tamaño de la foto en píxeles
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
  if (u_camara) { y *= 0.9; return GRIS * pow(y / (1.0 - y) / (0.162 / 0.838), vec3(1.0 / 1.7)); }
  return 0.5 * W2 * (y - 1.0 + sqrt((1.0 - y) * (1.0 - y) + 4.0 * y / W2));
}
vec3 curva(vec3 x) {
  if (u_camara || u_lineal) { x = pow(x / GRIS, vec3(1.7)) * (0.162 / 0.838); return x / (1.0 + x) / 0.9; }
  return x * (1.0 + x / W2) / (1.0 + x);
}

// Lectura de la foto. Al reducir promedia cuatro muestras, para que no parpadee ni se vea blanda.
vec3 leer(vec2 px, float paso) {
  vec2 uv = px / u_tam;
  if (paso <= 1.0) return textureLod(u_foto, uv, 0.0).rgb;
  float lod = max(0.0, log2(paso) - 1.0);
  vec2 a = paso * vec2(0.125, 0.375) / u_tam;
  vec2 b = paso * vec2(0.375, -0.125) / u_tam;
  return 0.25 * (textureLod(u_foto, uv + a, lod).rgb + textureLod(u_foto, uv - a, lod).rgb
               + textureLod(u_foto, uv + b, lod).rgb + textureLod(u_foto, uv - b, lod).rgb);
}
vec3 aEscena(vec3 foto) {
  if (u_lineal) return foto * u_base;
  return u_curvaATrabajo * curvaInversa(max(u_fotoACurva * foto, 0.0));
}
vec3 escena(vec3 foto) {
  vec3 x = max(u_balance * aEscena(foto), 0.0) * u_exposicion;
  return u_contraste == 1.0 ? x : GRIS * pow(x / GRIS, vec3(u_contraste));
}
`;

// Energía que atraviesa la emulsión y rebota en la base: solo luces altas, sobre todo rojas.
export const LUCES = `${COMUN}
uniform float u_paso;
out vec4 sale;
void main() {
  vec3 x = escena(leer(gl_FragCoord.xy * u_paso, u_paso));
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
  float suma = texture(u_entra, uv).r, peso = 1.0;
  int n = int(ceil(u_sigma * 3.0));
  for (int i = 1; i <= n; i += 2) {
    float a = float(i), b = a + 1.0;
    float wa = exp(-0.5 * a * a / (u_sigma * u_sigma));
    float wb = exp(-0.5 * b * b / (u_sigma * u_sigma));
    float w = wa + wb;
    vec2 d = u_dir * (a + wb / w);
    suma += w * (texture(u_entra, uv + d).r + texture(u_entra, uv - d).r);
    peso += 2.0 * w;
  }
  sale = vec4(suma / peso, 0.0, 0.0, 1.0);
}`;

export const REVELADO = `${COMUN}
uniform sampler2D u_luces, u_cerca, u_lejos;
uniform vec2 u_desp;       // píxel de salida -> píxel de la vista
uniform float u_paso;      // píxeles de foto por píxel de salida
uniform float u_alto;      // > 0: invierte el eje vertical (pantalla)
uniform float u_corte;     // a la izquierda se ve el original
uniform vec3 u_fondo;
uniform mat3 u_curvaASrgb;
uniform int u_trama;       // 1: difumina el paso a 8 bits

// Película con datos: tres tablas de color (negativo, luz sobre el papel, copia).
uniform highp sampler3D u_tA, u_tB, u_tC;
uniform bool u_datos, u_conPapel;
uniform vec2 u_rLuz, u_rPapel;
uniform vec3 u_dMin, u_dMax;
uniform float u_ajuste;

uniform bool u_neutra;
uniform mat3 u_sens, u_acop;
uniform vec3 u_vel, u_gamma, u_luz, u_escala, u_negro;
uniform vec2 u_pie, u_hombro;
uniform float u_papel, u_copia, u_intensidad, u_saturacion;
uniform float u_halo;
uniform vec3 u_grano;      // cantidad, tamaño en píxeles de foto, independencia de color
out vec4 sale;

const mat3 TRABAJO_A_SRGB = mat3(1.6604910, -0.1245505, -0.0181508, -0.5876411, 1.1328999, -0.1005789, -0.0728499, -0.0083494, 1.1187297);
// De luz de escena a pantalla, sin película.
vec3 aPantalla(vec3 x) { return u_curvaASrgb * curva(max(u_trabajoACurva * x, 0.0)); }

vec3 softplus(vec3 x) { return mix(log(1.0 + exp(min(x, 30.0))), x, step(30.0, x)); }

uvec3 pcg(uvec3 v) {
  v = v * 1664525u + 1013904223u;
  v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y;
  v ^= v >> 16u;
  v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y;
  return v;
}
// Cristales dispersos: cada celda deja una mancha en un punto al azar. Sin rejilla visible.
vec4 cristales(vec2 p, uint semilla) {
  ivec2 c = ivec2(floor(p));
  vec4 s = vec4(0.0);
  for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
    ivec2 q = c + ivec2(i, j);
    uvec3 a = pcg(uvec3(uvec2(q + 65536), semilla));
    uvec3 b = pcg(a);
    vec2 d = p - vec2(q) - vec2(a.xy) / 4294967295.0;
    float k = exp(-4.0 * dot(d, d));
    s += k * (vec4(vec3(b), float(a.z)) / 2147483647.5 - 1.0);
  }
  return s * 2.76;
}
vec3 grano(vec2 px) {
  float celda = max(u_grano.y, u_paso);
  float fuerza = u_grano.x * u_grano.y / celda;    // al alejarse, el grano se promedia
  vec4 n = 0.82 * cristales(px / celda, 7u);
  float grande = max(u_grano.y * 2.4, u_paso);
  n += 0.57 * (u_grano.y * 2.4 / grande) / (u_grano.y / celda) * cristales(px / grande + 91.7, 23u);
  return fuerza * mix(vec3(n.w), n.xyz, u_grano.z);
}

vec3 pelicula(vec3 x, vec2 px) {
  x = max(TRABAJO_A_SRGB * x, 0.0);
  vec3 h = log2(max(u_sens * x, 1e-6) / GRIS) + u_vel;
  vec3 t = u_pie.x + u_pie.y * softplus((h - u_pie.x) / u_pie.y);
  vec3 d = u_gamma * (u_hombro.x - u_hombro.y * softplus((u_hombro.x - t) / u_hombro.y));
  if (u_grano.x > 0.0) d += grano(px) * mix(0.4, 1.0, smoothstep(-6.0, -1.0, h.g));
  vec3 u = GRIS * exp2(u_acop * d + u_luz + u_copia);
  vec3 un = pow(u, vec3(u_papel));
  float c = pow(GRIS, u_papel) * (1.0 - GRIS) / GRIS;
  return max(u_negro + u_escala * un / (un + c), 0.0);
}

vec3 tabla(highp sampler3D t, vec3 c) {
  float n = float(textureSize(t, 0).x);
  return textureLod(t, (clamp(c, 0.0, 1.0) * (n - 1.0) + 0.5) / n, 0.0).rgb;
}
vec3 peliculaDatos(vec3 x, vec2 px) {
  vec3 luz = x;
  if (!u_conPapel) luz *= exp2(u_ajuste);
  vec3 d = tabla(u_tA, (log2(luz / GRIS + 0.001953125) - u_rLuz.x) / (u_rLuz.y - u_rLuz.x));
  vec3 rel = clamp((d - u_dMin) / (u_dMax - u_dMin), 0.0, 1.0);
  if (u_grano.x > 0.0) d += grano(px) * sqrt(0.04 + rel);    // más plata, más grano
  vec3 s = tabla(u_tB, (d - u_dMin) / (u_dMax - u_dMin));
  if (!u_conPapel) return 1.0 - pow(max(1.0 - s, 0.0), vec3(exp2(u_copia)));
  return tabla(u_tC, (s - (u_ajuste + u_copia) * 0.30103 - u_rPapel.x) / (u_rPapel.y - u_rPapel.x));
}

// Saturación en OKLab: cambia la intensidad del color sin mover su tono ni su luz.
vec3 saturar(vec3 c, float s) {
  const mat3 A = mat3(0.4122214708, 0.2119034982, 0.0883024619, 0.5363325363, 0.6806995451, 0.2817188376, 0.0514459929, 0.1073969566, 0.6299787005);
  const mat3 B = mat3(0.2104542553, 1.9779984951, 0.0259040371, 0.7936177850, -2.4285922050, 0.7827717662, -0.0040720468, 0.4505937099, -0.8086757660);
  const mat3 Bi = mat3(1.0, 1.0, 1.0, 0.3963377774, -0.1055613458, -0.0894841775, 0.2158037573, -0.0638541728, -1.2914855480);
  const mat3 Ai = mat3(4.0767416621, -1.2684380046, -0.0041960863, -3.3077115913, 2.6097574011, -0.7034186147, 0.2309699292, -0.3413193965, 1.7076147010);
  vec3 lab = B * pow(max(A * c, 0.0), vec3(1.0 / 3.0));
  lab.yz *= s;
  vec3 l = Bi * lab;
  return Ai * (l * l * l);
}
vec3 codificar(vec3 c) {
  c = clamp(c, 0.0, 1.0);
  return mix(12.92 * c, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c));
}

void main() {
  vec2 f = gl_FragCoord.xy;
  if (u_alto > 0.0) f.y = u_alto - f.y;
  vec2 px = (f + u_desp) * u_paso;
  if (px.x < 0.0 || px.y < 0.0 || px.x >= u_tam.x || px.y >= u_tam.y) { sale = vec4(u_fondo, 1.0); return; }

  vec3 foto = leer(px, u_paso);
  vec3 y = u_lineal ? aPantalla(aEscena(foto)) : u_curvaASrgb * u_fotoACurva * foto;
  if (f.x >= u_corte) {
    vec3 x = escena(foto);
    if (u_halo > 0.0) {
      vec2 uv = px / u_tam;
      float aqui = texture(u_luces, uv).r;
      float cerca = max(texture(u_cerca, uv).r - aqui, 0.0);
      float lejos = max(texture(u_lejos, uv).r - aqui, 0.0);
      x += u_halo * (cerca * vec3(1.0, 0.27, 0.05) + lejos * vec3(0.85, 0.13, 0.02));
    }
    vec3 limpia = aPantalla(x * exp2(u_copia));
    y = u_neutra ? limpia : mix(limpia, u_datos ? peliculaDatos(x, px) : pelicula(x, px), u_intensidad);
    if (u_saturacion != 1.0) y = saturar(y, u_saturacion);
  }
  y = codificar(y);
  if (u_trama == 1) {
    uvec3 r = pcg(uvec3(uvec2(px * 8.0 + 32.0), 5u)), q = pcg(r);
    y += (vec3(r) - vec3(q)) / 4294967295.0 / 255.0;
  }
  sale = vec4(y, 1.0);
}`;
