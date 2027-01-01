// Prismas delante del objetivo, el arcoíris que dejan al sol y los colores que sacan de las luces.

export const TIPOS_ARCO = ['franja', 'arco', 'destellos'], CENTRO_ARCO = [0.38, 0.40];
/** Medio largo del arcoíris, en partes del lado corto de la foto. */
export const largoArco = (v) => 0.08 + 0.011 * v;
/** Un prisma ocupa el sitio del vidrio: se usa uno u otro. */
export const PRISMAS = ['cristal', 'reflejo', 'caleido', 'fantasma', 'repite', 'anillo'];
export const esPrisma = (a) => PRISMAS.includes(a.vidrio);
/** Vidrios, prismas y arcoíris que necesitan separar al sujeto del fondo. */
export const vidrioConSujeto = (a) => (!!a.vidrio && (esPrisma(a) ? !!a.sujetoVidrio : a.zonaVidrio === 'fondo')) || (a.arcoiris > 0 && !!a.arcoDetras);
/** Caras de cada talla: lados, radio de la cara central, borde y giro. Las usan el motor y el dibujo del panel. */
export const TALLA = {
  triangulo: { n: 3, mesa: 0, borde: 0.62, giro: -Math.PI / 6 }, cuadrado: { n: 4, mesa: 0.34, borde: 0.86, giro: -Math.PI / 4 },
  hexagono: { n: 6, mesa: 0.34, borde: 0.86, giro: 0 }, gema: { n: 8, mesa: 0.30, borde: 0.86, giro: 0 },
};
/** Radio del centro del caleidoscopio y lados de su espejo. Las tallas abiertas no cierran: valen por el hexágono. */
export const MESA_CALEIDO = 0.62;
/** Franja de la repetición y radios del anillo, en partes del tamaño. */
export const ANCHO_REPITE = 0.60, ANILLO = [0.62, 1.00];
export const tallaCaleido = (corte) => TALLA[corte] ?? TALLA.hexagono;

const ESPECTRO = `
float cuad(float x) { return x * x; }
// Del rojo (-1) al violeta (1), en Rec.2020 lineal.
vec3 espectro(float t) {
  vec3 q = (vec3(t) - vec3(-0.56, -0.03, 0.56)) / vec3(0.42, 0.36, 0.38), c = exp(-q * q);
  c.r += 0.20 * exp(-cuad((t - 0.98) / 0.24)); return c;
}`;

/** `u_prisma`: arcoíris y suavidad del borde. `u_talla`: lados, cara central, borde, giro. */
export const PRISMA = (tipo) => `${ESPECTRO}
uniform vec2 u_prisma;
uniform vec4 u_talla;
uniform int u_anillo;            // la gema tiene un segundo anillo de caras, inclinado al revés
// Más allá del borde la foto sigue en espejo: estirar el último píxel deja rayas.
vec2 enFoto(vec2 q) { q = mod(q, 2.0 * u_tam); return u_tam - abs(q - u_tam); }
// La foto vista a través de una cara. \`e\` es cuánto separa los colores: se suman muchos tonos, no tres copias.
vec4 porCara(vec2 q, vec2 e, float paso) {
  float L = length(e);
  if (L < 0.4 * paso) { vec3 x = desviada(enFoto(q), paso); return vec4(x, g_det); }
  int n = L < 3.0 * paso ? 7 : 16; float p = max(paso, 2.2 * L / float(n)), det = 0.0; vec3 s = vec3(0.0), k = vec3(0.0);
  for (int i = 0; i < n; i++) {
    float t = 2.0 * (float(i) + 0.5) / float(n) - 1.0; vec3 c = espectro(t);
    s += c * desviada(enFoto(q + e * t), p); k += c; det += c.g * g_det;
  }
  return vec4(s / k, det / k.g);
}
vec3 porVidrio(vec2 px, float paso, float w0) {
  float R = u_vidrio2.z, f = u_vidrio.z, ang = u_vidrio.w, arco = pow(u_prisma.x, 1.4), suave = u_prisma.y, fuera = 0.0;
  vec4 suma = vec4(0.0); float brillo = 0.0;
#if ${tipo} == 3
  // Cristal tallado. Cada cara desplaza la foto; los bordes se funden porque el cristal está pegado al objetivo.
  float s = 0.004 + 0.20 * suave * suave, vivo = 1.0 - smoothstep(0.0, 0.7, suave), junta = 9.0; vec2 p = girar(px - u_vidrio2.xy, ang) / R;
#define CARA(n_, fuerza_, peso_, luz_) { float q_ = peso_; if (q_ > 0.003) { vec2 d_ = girar(n_, -ang) * (-R * 0.62 * f * (fuerza_)); suma += q_ * vec4(vec3(luz_), 1.0) * porCara(px + d_, d_ * arco * 0.30, paso); } }
  if (u_corteVidrio == 0) {
    fuera = 1.0 - smoothstep(-s, s, p.x); junta = abs(p.x);
    CARA(vec2(1.0, 0.0), 0.7 + 0.5 * clamp(p.x, 0.0, 1.0), 1.0 - fuera, 1.0)
  } else if (u_corteVidrio == 1) {
    float b = max(abs(p.x), abs(p.y)), d = smoothstep(-s, s, p.x); fuera = smoothstep(1.0 - s, 1.0 + s, b); junta = min(abs(p.x), abs(b - 1.0));
    CARA(vec2(1.0, 0.0), 1.0, (1.0 - fuera) * d, 1.0) CARA(vec2(-1.0, 0.0), 1.0, (1.0 - fuera) * (1.0 - d), 1.0)
  } else {
    int N = int(u_talla.x); float g = 6.2831853 / u_talla.x, alto = -9.0, otro = -9.0, h[8], total = 0.0, tau = 0.45 * s;
    for (int k = 0; k < N; k++) { float a = float(k) * g + u_talla.w; h[k] = dot(p, vec2(cos(a), sin(a))); if (h[k] > alto) { otro = alto; alto = h[k]; } else otro = max(otro, h[k]); }
    for (int k = 0; k < N; k++) total += exp((h[k] - alto) / tau);
    fuera = smoothstep(u_talla.z - s, u_talla.z + s, alto);
    float mesa = u_talla.y > 0.0 ? 1.0 - smoothstep(u_talla.y - s, u_talla.y + s, alto) : 0.0, anillo = u_anillo == 1 ? smoothstep(0.58 - s, 0.58 + s, alto) : 0.0;
    junta = min(abs(alto - u_talla.z), alto > u_talla.y ? 0.7 * (alto - otro) : 9.0); if (u_talla.y > 0.0) junta = min(junta, abs(alto - u_talla.y)); if (u_anillo == 1) junta = min(junta, abs(alto - 0.58));
    if (mesa > 0.003) suma += (1.0 - fuera) * mesa * vec4(conLente(px, paso), g_det);
    for (int k = 0; k < N; k++) {
      float w = (1.0 - fuera) * (1.0 - mesa) * exp((h[k] - alto) / tau) / total, a = float(k) * g + u_talla.w, luz = 1.0 + 0.07 * sin(float(k) * 2.4 + 0.6);
      CARA(vec2(cos(a), sin(a)), 1.0, w * (1.0 - anillo), luz) CARA(vec2(cos(a), sin(a)), -0.65, w * anillo, luz)
    }
  }
  brillo = vivo * exp(-cuad(junta / 0.010)) * (1.0 - step(0.5, fuera) * step(0.03, junta)); vec3 iris = 0.55 + 0.45 * cos(6.2832 * (p.x * 1.3 + p.y) + vec3(0.0, 2.1, 4.2));
  if (fuera > 0.003) suma += fuera * vec4(conLente(px, paso), g_det);
  suma.rgb += brillo * 0.22 * (suma.rgb + 0.05) * iris;
#elif ${tipo} == 4
  // Reflejo: el cristal hace de espejo a un lado de la línea, cada vez más borroso.
  float m = min(u_tam.x, u_tam.y), s = m * (0.003 + 0.26 * suave * suave); vec2 n = vec2(cos(ang), sin(ang)); float d = dot(px - u_vidrio2.xy, n), w = smoothstep(-s, s, d) * min(1.0, f * 1.7), b = max(d, 0.0);
  fuera = 1.0 - w; suma = fuera * vec4(conLente(px, paso), g_det);
  if (w > 0.003) suma += w * vec4(vec3(0.94), 1.0) * porCara(px - n * 2.0 * b, n * arco * (0.012 * m + 0.07 * b), max(paso, b * (0.004 + 0.022 * suave)));
  // El canto del cristal deja una línea de colores.
  float canto = m * (0.010 + 0.05 * suave); suma.rgb += min(1.0, f * 1.7) * arco * 0.55 * espectro(clamp(d / canto, -2.5, 2.5)) * (suma.rgb + 0.03);
#elif ${tipo} == 5
  // Caleidoscopio: el centro queda limpio y alrededor se repite en espejo.
  int N = int(u_talla.x); float g = 6.2831853 / u_talla.x, mesa = ${MESA_CALEIDO.toFixed(2)}, lejos = 0.0, veces = 0.0; vec2 p = girar(px - u_vidrio2.xy, ang) / R, q = p, dir = vec2(0.0);
  for (int i = 0; i < 8; i++) {
    float alto = -9.0; vec2 n = vec2(0.0);
    for (int k = 0; k < N; k++) { float a = float(k) * g + u_talla.w; vec2 c = vec2(cos(a), sin(a)); float h = dot(q, c); if (h > alto) { alto = h; n = c; } }
    if (i == 0) { lejos = max(alto - mesa, 0.0); dir = n; }
    if (alto <= mesa) break;
    q -= 2.0 * (alto - mesa) * n; veces += 1.0;
  }
  float w = smoothstep(0.0, 0.004 + 0.5 * suave * suave, lejos) * min(1.0, f * 1.7); fuera = 1.0 - w;
  suma = fuera * vec4(conLente(px, paso), g_det);
  if (w > 0.003) suma += w * vec4(vec3(pow(0.90, veces)), 1.0) * porCara(u_vidrio2.xy + girar(q, -ang) * R, girar(dir, -ang) * arco * R * 0.10 * min(lejos + 0.05, 1.0), max(paso, R * 0.014 * suave * min(lejos, 1.5)));
#elif ${tipo} == 6
  // Doble fantasma: dos copias transparentes, una a cada lado.
  float m = min(u_tam.x, u_tam.y), p = max(paso, m * 0.020 * suave * suave); vec2 d = vec2(cos(ang), sin(ang)) * m * 0.44 * f;
  suma = 0.62 * vec4(conLente(px, paso), g_det) + 0.22 * vec4(vec3(1.0), 0.6) * porCara(px - d, -d * arco * 0.45, p) + 0.16 * vec4(vec3(1.0), 0.6) * porCara(px + d, d * arco * 0.45, p);
#elif ${tipo} == 7
  // Repetición en línea: a un lado la foto, al otro franjas que la repiten cada vez más lejos.
  float ancho = R * ${ANCHO_REPITE.toFixed(2)}, k = dot(px - u_vidrio2.xy, vec2(cos(ang), sin(ang))) / ancho, j = max(floor(k + 0.5), 0.0), s = 0.004 + 0.49 * suave, w = smoothstep(-s, s, k - j); vec2 n = vec2(cos(ang), sin(ang)) * ancho * (0.25 + f);
  for (int i = 0; i < 2; i++) {
    float v = i == 0 ? 1.0 - w : w, h = j + float(i); if (v < 0.003) continue;
    suma += v * (h < 0.5 ? vec4(conLente(px, paso), g_det) : vec4(vec3(pow(0.96, h)), 1.0) * porCara(px - n * h, -n * arco * 0.22 * (0.7 + 0.3 * h), paso));
  }
  brillo = (1.0 - smoothstep(0.0, 0.7, suave)) * exp(-cuad((k - j) * ancho / (R * 0.006))); suma.rgb += brillo * 0.20 * (suma.rgb + 0.05);
#else
  // Anillo: un tubo de cristal alrededor del objetivo refleja la escena y la tiñe de colores.
  vec2 v = (px - u_vidrio2.xy) / R; float r = length(v), t = (r - ${ANILLO[0].toFixed(2)}) / ${(ANILLO[1] - ANILLO[0]).toFixed(2)}, s = 0.02 + 0.55 * suave, w = smoothstep(0.0, s, t) * (1.0 - smoothstep(1.0 - s * 0.6, 1.0 + s * 0.6, t)) * min(1.0, f * 1.7); vec2 dir = v / max(r, 1e-4);
  suma = vec4(conLente(px, paso), g_det);
  if (w > 0.003) {
    vec4 c = porCara(u_vidrio2.xy + dir * R * (${ANILLO[0].toFixed(2)} - 0.9 * (r - ${ANILLO[0].toFixed(2)})), dir * R * arco * 0.10, max(paso, R * (0.006 + 0.045 * suave)));
    float a = atan(v.y, v.x), veta = 0.45 + 0.75 * ruido(vec2(cos(a), sin(a)) * 3.0 + 9.0, 41u) + 0.35 * ruido(vec2(cos(a), sin(a)) * 11.0 + 31.0, 42u);
    c.rgb = c.rgb * 0.95 + arco * veta * espectro(t * 2.6 - 1.3) * (0.9 * c.rgb + 0.14); suma = mix(suma, c, w);
  }
#endif
  if (w0 < 0.998) { vec3 x = conLente(px, paso); suma = mix(vec4(x, g_det), suma, w0); }
  g_det = suma.a; return suma.rgb;
}`;

/** Arcoíris de un prisma al sol. Es luz: aclara lo que toca y suma un velo. Va antes de la película. */
export const ARCOIRIS = (conEspectro) => `${conEspectro ? '' : ESPECTRO}
uniform vec4 u_arco;             // centro en px, ángulo, cantidad
uniform vec4 u_arco2;            // largo y ancho en px, forma, detrás del sujeto
uniform int u_semillaArco;
vec3 franja(float u, float v, float nudo) {
  float vetas = 0.72 + 0.28 * ruido(vec2(v * 5.0 + nudo, u * 1.3 + nudo), 31u) + 0.18 * ruido(vec2(v * 17.0, u * 0.7 + nudo), 32u);
  return espectro(v) * smoothstep(1.5, 0.7, abs(v)) * vetas;
}
vec3 conArco(vec3 x, vec2 px) {
  vec2 q = girar(px - u_arco.xy, u_arco.z); vec3 l = vec3(0.0); float L = u_arco2.x, A = u_arco2.y; uint s = uint(u_semillaArco);
  if (u_arco2.z < 0.5) { float u = q.x / L; l = franja(u, q.y / A * (1.0 + 0.25 * u) + 0.25 * u * u, float(u_semillaArco)) * exp(-1.6 * u * u * u * u - 0.9 * u * u); }
  else if (u_arco2.z < 1.5) { vec2 c = q - vec2(0.0, L); float t = atan(q.x, L - q.y); l = franja(t, (L - length(c)) / A, float(u_semillaArco)) * exp(-cuad(t / 0.95)) * step(0.05 * L, length(c)); }
  else for (int i = 0; i < 9; i++) {
    vec2 k = vec2(float(i), 3.0); float a = 6.2831853 * azar(k, s), r = sqrt(azar(k + 11.0, s)), z = 0.35 + 0.9 * azar(k + 23.0, s);
    vec2 v = girar(q - L * r * vec2(cos(a), 0.7 * sin(a)), 0.9 * (azar(k + 37.0, s) - 0.5)) / (A * z * vec2(1.9, 0.62)); l += franja(v.x, v.y + 0.3 * v.x * v.x, float(i)) * exp(-1.5 * dot(v, v) * 0.55) * (0.55 + 0.6 * azar(k + 51.0, s));
  }
  if (u_arco2.w > 0.5) l *= 1.0 - texture(u_mascara, enArchivo(px)).r;
  l = mix(l, vec3(dot(l, vec3(0.33))), 0.16) * u_arco.w; return x * (1.0 + 2.2 * l) + 0.16 * l;
}`;

/** Luces de cristal: cada foco pequeño se abre en arcoíris a su alrededor, como con una red de difracción. */
export const CHISPAS = `#version 300 es
precision highp float;
uniform sampler2D u_entra;
uniform vec2 u_pixel;
uniform vec4 u_chispa;           // cantidad, alcance en px, giro, brazos
out vec4 sale;
${ESPECTRO}
void main() {
  vec2 uv = gl_FragCoord.xy * u_pixel; vec3 y = vec3(0.0);
  for (float b = 0.0; b < u_chispa.w; b++) {
    float t = u_chispa.z + b * 6.2831853 / u_chispa.w; vec2 d = vec2(cos(t), sin(t)) * u_pixel * u_chispa.y;
    for (float i = 0.0; i < 20.0; i++) { float k = (i + 0.5) / 20.0; y += espectro(1.0 - 2.0 * k) * texture(u_entra, uv - d * (0.42 + 0.58 * k)).rgb; }
  }
  sale = vec4(y * u_chispa.x / 20.0, 1.0);
}`;
