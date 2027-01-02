// Prismas delante del objetivo, el arcoíris que dejan al sol y los colores que sacan de las luces.

import { ESPECTRO_ACUMULADO, N_ESPECTRO } from './espectro.js';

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
/** Tamaño de la cara del centro, y grueso del tubo del anillo, con el ajuste del panel. */
export const mesaDe = (a) => { const k = (a.mesaPrisma ?? 50) / 50, t = TALLA[a.corteVidrio]; if (a.vidrio === 'caleido') return Math.max(0.12, MESA_CALEIDO * k); return t?.mesa ? Math.min(t.n === 8 ? 0.53 : t.borde - 0.06, Math.max(0.04, t.mesa * k)) : 0; };
export const dentroAnillo = (a) => Math.max(0.15, 1 - (1 - ANILLO[0]) * Math.max(0.1, (a.mesaPrisma ?? 50) / 50));
export const tallaCaleido = (corte) => TALLA[corte] ?? TALLA.hexagono;

const ESPECTRO = `
const vec3 SUMA[${N_ESPECTRO}] = vec3[${N_ESPECTRO}](${ESPECTRO_ACUMULADO});
float cuad(float x) { return x * x; }
vec3 hasta(float t) { float x = clamp(t * 0.5 + 0.5, 0.0, 0.9999) * ${N_ESPECTRO - 1}.0; int i = int(x); return mix(SUMA[i], SUMA[i + 1], x - float(i)); }
// Color de la luz a cada lado de un prisma, del rojo (-1) al violeta (1). En conjunto suma blanco.
vec3 espectro(float t) { return (hasta(t + 0.10) - hasta(t - 0.10)) * 10.0; }
// Lo mismo a través de una rendija ancha: los colores se montan y el centro queda blanco. \`a\` es la mitad de su ancho.
vec3 rendija(float t, float a) {
  vec3 y = vec3(0.0); for (float i = -1.0; i <= 1.0; i++) y += (i == 0.0 ? 0.44 : 0.28) * (hasta(t + a + 0.17 * i) - hasta(t - a + 0.17 * i));
  return y / pow(min(a, 1.0), 0.75);
}`;

/** `u_prisma`: arcoíris, suavidad del borde, transparencia de las copias y si se repite a los dos lados. `u_talla`: lados, cara central, borde, giro. */
export const PRISMA = (tipo) => `${ESPECTRO}
uniform vec4 u_prisma;
uniform vec4 u_talla;
uniform vec4 u_prisma2;          // luz, saturación y tono de las copias; neblina
uniform vec4 u_prisma3;          // brillo del canto, centro limpio en px, opacidad, escala de cada copia
uniform vec4 u_prisma4;          // copias, equilibrio, ondas, caída de la luz; en el anillo, su radio interior
uniform int u_anillo;            // la gema tiene un segundo anillo de caras, inclinado al revés
// Más allá del borde la foto sigue en espejo: estirar el último píxel deja rayas.
vec2 enFoto(vec2 q) { q = mod(q, 2.0 * u_tam); return u_tam - abs(q - u_tam); }
// Una sola lectura, ya reducida: basta cuando se promedian muchas que se solapan.
vec3 una(vec2 px, float paso) {
#if LENTE == 0
  px = clamp(px, vec2(0.5), u_tam - 0.5); vec2 s = enArchivo(px); float v = 1.0;
  if (u_lente) { vec2 c = (s - 0.5) * u_tamF; float q = dot(c, c) * u_radios.y * u_radios.y; v = 1.0 / max(1.0 + q * (u_vin.x + q * (u_vin.y + q * u_vin.z)), 0.1); }
  vec4 m = textureLod(u_foto, s, max(0.0, log2(paso * finura()))); g_det = m.a; vec3 x = aEscena(m.rgb) * v; return u_conReluz ? x * texture(u_reluz, s).rgb : x;
#else
  return desviada(px, paso);
#endif
}
// Luz y color propios de las copias.
vec3 copia(vec3 x) { x = max(mix(vec3(dot(x, vec3(0.27, 0.68, 0.05))), x, 1.0 + u_prisma2.y), 0.0) * exp2(u_prisma2.x * 1.5); return x * (1.0 + u_prisma2.z * vec3(0.22, 0.01, -0.28)); }
// La foto vista a través de una cara. \`e\` es cuánto separa los colores: se suman muchos tonos, no tres copias.
// Los medios tonos pierden color al mezclarse; lo que de verdad se abre en arcoíris son las luces y los bordes contra ellas.
vec4 porCara(vec2 q, vec2 e, float paso) {
  float L = length(e);
  if (L < 0.4 * paso) { vec3 x = desviada(enFoto(q), paso); return vec4(copia(x), g_det); }
  int n = L < 3.0 * paso ? 7 : 16; float p = max(paso, 2.2 * L / float(n)), det = 0.0, peso = 0.0; vec3 s = vec3(0.0), k = vec3(0.0), gris = vec3(0.0);
  for (int i = 0; i < n; i++) {
    float t = 2.0 * (float(i) + 0.5) / float(n) - 1.0, g = exp(-2.5 * t * t); vec3 c = espectro(t), x = una(enFoto(q + e * t), p);
    s += c * x; k += c; gris += g * x; peso += g; det += g * g_det;
  }
  s /= k; gris /= peso; float l = dot(gris, vec3(0.27, 0.68, 0.05));
  return vec4(copia(mix(gris, s, 0.45 + 0.45 * smoothstep(0.10, 0.90, l))), det / peso);
}
// Luz de la propia escena que se dispersa dentro del cristal: un velo muy tenue con el color de la zona.
vec3 velo(vec2 q, float r) { float g = g_det; vec3 y = vec3(0.0); for (float i = 0.0; i < 6.0; i++) { float t = i * 2.39996; y += una(enFoto(q + r * sqrt((i + 0.5) / 6.0) * vec2(cos(t), sin(t))), r * 0.6); } g_det = g; return y / 6.0; }
// Brillo del canto del cristal: fino, blanco y a trozos.
float filo(float d, float ancho, vec2 p) { return u_prisma3.x * exp(-cuad(d / ancho)) * smoothstep(0.35, 0.85, ruido(p * 2.3 + 17.0, 51u)); }
vec3 porVidrio(vec2 px, float paso, float w0) {
  float R = u_vidrio2.z, f = u_vidrio.z, ang = u_vidrio.w, arco = pow(u_prisma.x, 1.4), suave = u_prisma.y, fuera = 0.0;
  vec4 suma = vec4(0.0); float brillo = 0.0, hecho = 0.0, limpio = 0.0, menor = min(u_tam.x, u_tam.y); vec2 eje = u_vidrio2.xy;
  w0 *= u_prisma3.z; if (u_prisma3.y > 0.0) w0 *= smoothstep(0.55 * u_prisma3.y, u_prisma3.y, length(px - eje)); if (w0 < 0.002) return conLente(px, paso);
#if ${tipo} == 3
  // Cristal tallado. Cada cara desplaza la foto; los bordes se funden porque el cristal está pegado al objetivo.
  float s = 0.004 + 0.24 * suave * suave, vivo = 1.0 - smoothstep(0.0, 0.6, suave), junta = 9.0; vec2 p = girar(px - u_vidrio2.xy, ang) / R;
  vec4 caras[16]; int nc = 0;      // de cada cara que se ve: hacia dónde mira y cuánto, peso y luz
#define CARA(n_, fuerza_, peso_, luz_) { float q_ = (peso_) - 0.02; if (q_ > 0.0) { caras[nc++] = vec4((n_) * (fuerza_), q_, luz_); hecho += q_; } }
  // Las caras que apenas asoman no se calculan; el peso de las demás se reparte después.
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
    limpio = fuera + (1.0 - fuera) * mesa;
    for (int k = 0; k < N; k++) {
      float w = (1.0 - fuera) * (1.0 - mesa) * exp((h[k] - alto) / tau) / total, a = float(k) * g + u_talla.w, luz = 1.0 + 0.07 * sin(float(k) * 2.4 + 0.6);
      CARA(vec2(cos(a), sin(a)), 1.0, w * (1.0 - anillo), luz) CARA(vec2(cos(a), sin(a)), -0.65, w * anillo, luz)
    }
  }
  for (int i = 0; i < nc; i++) {
    vec2 d = girar(caras[i].xy, -ang) * (-R * 0.62 * f);
    suma += caras[i].z * vec4(vec3(caras[i].w), 1.0) * porCara(eje + (px - eje) * u_prisma3.w + d, d * arco * 0.30, max(paso, R * 0.010 * suave * (0.4 + length(p))));
  }
  float dentro = 1.0 - fuera; limpio = hecho > 0.0 ? max(limpio, fuera) : 1.0; limpio = mix(limpio, 1.0, 0.85 * u_prisma.z * dentro); suma *= (1.0 - limpio) / max(hecho, 1e-4);
  if (limpio > 0.003) suma += limpio * vec4(conLente(px, paso), g_det);
  suma.rgb = mix(suma.rgb, velo(px, R * 0.35), min(0.10 * u_prisma2.w, 0.6) * dentro * (0.3 + suave));
  suma.rgb += vivo * filo(junta, 0.007, p) * max(dentro, 0.5) * 0.45 * (suma.rgb + 0.04);
#elif ${tipo} == 4
  // Reflejo: el cristal hace de espejo a un lado de la línea, cada vez más borroso.
  float m = menor, s = m * (0.003 + 0.26 * suave * suave); vec2 n = vec2(cos(ang), sin(ang)); float d = dot(px - u_vidrio2.xy, n), w = smoothstep(-s, s, d) * min(1.0, f * 1.7), b = max(d, 0.0);
  fuera = 1.0 - w; suma = fuera * vec4(conLente(px, paso), g_det);
  // Ondas de agua: más juntas cerca de la línea y más anchas lejos.
  vec2 t = vec2(-n.y, n.x), ola = vec2(0.0); if (u_prisma4.z > 0.0) { float l = b / m, z = dot(px, t) / m, y = log(1.0 + 9.0 * l); ola = u_prisma4.z * m * (0.014 + 0.22 * l) * (n * (ruido(vec2(y * 15.0, z * 2.6 / (0.25 + l)), 61u) - 0.5) + t * 0.5 * (ruido(vec2(y * 11.0 + 40.0, z * 2.0 / (0.25 + l)), 62u) - 0.5)); }
  if (w > 0.003) suma += w * vec4(vec3(0.94 * exp(-u_prisma4.w * 3.0 * b / m)), 1.0) * porCara(px - n * 2.0 * b + ola, n * arco * (0.012 * m + 0.07 * b), max(paso, b * (0.004 + 0.022 * suave)));
  // El canto del cristal deja una línea de colores.
  float canto = m * (0.016 + 0.07 * suave), v = dot(px - u_vidrio2.xy, vec2(-n.y, n.x)) / m;
  suma.rgb = mix(suma.rgb, velo(px, m * 0.10), min(0.16 * u_prisma2.w, 0.7) * w);
  suma.rgb += u_prisma3.x * min(1.0, f * 1.7) * u_prisma.x * 1.1 * rendija(d / canto, 0.55) * (0.15 + 0.85 * smoothstep(0.30, 0.80, ruido(vec2(v * 2.6 + 3.0, 1.0), 52u))) * (suma.rgb + 0.012);
#elif ${tipo} == 5
  // Caleidoscopio: el centro queda limpio y alrededor se repite en espejo.
  int N = int(u_talla.x); float g = 6.2831853 / u_talla.x, mesa = u_talla.y, lejos = 0.0, veces = 0.0; vec2 p = girar(px - u_vidrio2.xy, ang) / R, q = p, dir = vec2(0.0);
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
  // Doble fantasma: copias transparentes a los lados, cada vez más lejos y más tenues.
  float m = menor, p = max(paso, m * 0.020 * suave * suave), k = 1.0 - 0.75 * u_prisma.z, peso = 0.0; vec2 d = vec2(cos(ang), sin(ang)) * m * 0.44 * f, c = 0.5 * u_tam;
  vec4 x = vec4(conLente(px, paso), g_det); vec3 y = vec3(0.0); int n = int(u_prisma4.x);
  for (int i = 0; i < n; i++) { float lado = (i & 1) == 0 ? -1.0 : 1.0, h = float(i / 2 + 1), v = (lado < 0.0 ? 0.54 : 0.46) * pow(0.62, h - 1.0) * max(1.0 + lado * u_prisma4.y, 0.0); if (v < 0.004) continue; y += v * porCara(c + (px - c) * pow(u_prisma3.w, h) + lado * h * d, lado * h * d * arco * 0.45, p * h).rgb; peso += v; }
  suma = mix(x, vec4(mix(0.50 * x.rgb + 0.50 * y / max(peso, 1e-3), velo(px, m * 0.12), max(u_prisma2.w - 1.0, 0.0) * 0.25), 0.7 * x.a), peso > 0.0 ? k : 0.0);
#elif ${tipo} == 7
  // Repetición en línea: a un lado la foto, al otro franjas que la repiten cada vez más lejos.
  float ancho = R * ${ANCHO_REPITE.toFixed(2)}, k = dot(px - u_vidrio2.xy, vec2(cos(ang), sin(ang))) / ancho, lado = 1.0; if (u_prisma.w > 0.5) { lado = sign(k); k = abs(k) - 0.5; }
  float j = max(floor(k + 0.5), 0.0), s = 0.004 + 0.49 * suave, w = smoothstep(-s, s, k - j); vec2 n = lado * vec2(cos(ang), sin(ang)) * ancho * (0.25 + f); vec4 limpia = vec4(conLente(px, paso), g_det);
  for (int i = 0; i < 2; i++) {
    float v = i == 0 ? 1.0 - w : w, h = j + float(i); if (v < 0.003) continue;
    suma += v * (h < 0.5 ? limpia : mix(limpia, vec4(vec3(pow(0.97 - 0.45 * u_prisma4.w, h)), 1.0) * porCara(eje + (px - eje) * pow(u_prisma3.w, h) - n * h, -n * arco * 0.22 * (0.7 + 0.3 * h), max(paso, R * 0.006 * suave * h)), pow(1.0 - 0.6 * u_prisma.z, h)));
  }
  brillo = (1.0 - smoothstep(0.0, 0.6, suave)) * step(0.5, j + 0.5 * step(0.0, k)) * filo((k - j) * ancho / R, 0.005, (px - u_vidrio2.xy) / R); suma.rgb += brillo * 0.40 * (suma.rgb + 0.04); if (u_prisma2.w > 1.0) suma.rgb = mix(suma.rgb, velo(px, R * 0.20), (u_prisma2.w - 1.0) * 0.35 * smoothstep(-0.1, 0.3, k));
#else
  // Anillo: un tubo de cristal delante del objetivo. Dobla la escena en su pared y abre la luz en arcos de colores.
  vec2 v = (px - u_vidrio2.xy) / R; float r = length(v), r0 = u_prisma4.x, t = (r - r0) / (1.0 - r0), s = 0.03 + 0.42 * suave, w = smoothstep(-s * 0.4, s, t) * (1.0 - smoothstep(1.0 - s * 0.6, 1.0 + s * 0.8, t)) * min(1.0, f * 1.7); vec2 dir = v / max(r, 1e-4);
  suma = vec4(conLente(px, paso), g_det);
  if (w > 0.003) {
    vec4 c = porCara(u_vidrio2.xy + dir * R * (r0 - 0.9 * (r - r0)), dir * R * arco * 0.10, max(paso, R * (0.003 + 0.016 * suave)));
    c.rgb = mix(c.rgb, velo(px, R * 0.20), min(0.18 * u_prisma2.w, 0.7));
    // La luz sale de la escena: cada tramo del anillo brilla según lo que tiene alrededor, con un resto de la luz general.
    const vec3 Y = vec3(0.27, 0.68, 0.05); float luz = 0.0, det = g_det; for (float i = 0.0; i < 3.0; i++) luz += dot(una(enFoto(u_vidrio2.xy + dir * R * (0.45 + 0.45 * i)), R * 0.30), Y) / 3.0; g_det = det;
    luz = 0.20 + 0.95 * luz / (luz + 0.35);
    float abre = mix(1.05, 0.42, smoothstep(0.0, 1.0, u_prisma.x)) + 0.12 * suave; vec3 y = vec3(0.0);
    for (int i = 0; i < 6; i++) {          // arcos casi concéntricos, cada uno con su sitio, su grosor y su tramo
      vec2 k = vec2(float(i), 5.0); float a = 6.2831853 * azar(k, 51u), lado = dot(dir, vec2(cos(a), sin(a))), g = (i == 0 ? 0.30 : 0.025 + 0.11 * cuad(azar(k + 7.0, 52u))) * (0.80 + 0.9 * suave);
      float z = (i == 0 ? 0.48 : 0.14 + 0.72 * azar(k + 13.0, 53u)) + 0.11 * lado, q = (t - z) / g;
      float tramo = i == 0 ? 0.10 + 1.15 * smoothstep(0.22, 0.78, ruido(dir * 1.25 + 9.0, 41u)) : 1.25 * smoothstep(-0.25 + 0.7 * azar(k + 29.0, 54u), 1.0, lado) * (0.45 + 0.9 * ruido(dir * 4.0 + k * 3.0, 43u));
      y += rendija(q * (1.0 + abre), abre) * tramo * (i == 0 ? 0.50 : 0.62);
    }
    y *= 0.82 + 0.36 * ruido(vec2(atan(dir.y, dir.x) * 7.0, t * 2.0) + 31.0, 42u);
    c.rgb = c.rgb * (1.0 - 0.25 * min(1.0, arco * 2.0)) + pow(max(u_prisma.x, 0.0), 0.65) * 1.05 * luz * mix(vec3(dot(y, vec3(0.30, 0.45, 0.25))), y, 0.82); suma = mix(suma, c, w);
  }
#endif
  if (w0 < 0.998) { vec3 x = conLente(px, paso); suma = mix(vec4(x, g_det), suma, w0); }
  g_det = suma.a; return suma.rgb;
}`;

/**
 * La luz que deja un prisma al sol. El sol no es un punto: los colores se montan unos sobre otros, el centro queda casi
 * blanco y solo los bordes se tiñen. Multiplica lo que ya hay, así que el pelo o una sombra profunda apenas se encienden.
 */
export const ARCOIRIS = (conEspectro) => `${conEspectro ? '' : ESPECTRO}
uniform vec4 u_arco;             // centro en px, ángulo, cantidad
uniform vec4 u_arco2;            // largo y ancho en px, forma, detrás del sujeto
uniform vec3 u_arco3;            // curva de la franja, fuerza de las vetas y tono
uniform float u_colorArco;       // de una luz casi blanca a colores vivos
uniform int u_semillaArco;
vec3 haz(float v) { float a = mix(1.20, 0.26, u_colorArco); vec3 y = rendija(v * (1.0 + a), a); return mix(y, vec3(dot(y, vec3(0.30, 0.45, 0.25))), 0.12); }
// El cristal nunca es perfecto: la luz llega en vetas finas a lo largo del haz y con más fuerza en unos sitios que en otros.
float vetas(float u, float v, float n) {
  float w = ruido(vec2(u * 1.1 + n * 3.7, v * 0.9 + n), 31u) - 0.5, a = ruido(vec2(v * 3.4 + 2.2 * w + n * 9.1, u * 0.55 + n), 32u), b = ruido(vec2(v * 9.0 + 3.0 * w + n, u * 0.9 + 7.0), 33u);
  float filo = 1.0 - abs(2.0 * a - 1.0); return max(mix(0.72, (0.42 + 0.85 * filo * filo * filo + 0.28 * b) * (0.50 + 0.75 * ruido(vec2(u * 2.3 + n * 5.3, v * 0.35), 34u)), u_arco3.y), 0.0);
}
vec3 conArco(vec3 x, vec2 px, float paso) {
  float L = u_arco2.x, A = u_arco2.y, n = float(u_semillaArco), g = g_det, velo = 0.010; vec3 l = vec3(0.0);
  // La luz se dobla un poco sobre lo que toca: se adivina el volumen por las luces y sombras de la zona.
  float forma = clamp(log2(dot(desviada(clamp(px, vec2(0.5), u_tam - 0.5), max(paso, A * 0.55)), vec3(0.3, 0.6, 0.1)) + 0.02) + 2.5, -2.5, 2.5); g_det = g;
  vec2 q = girar(px - u_arco.xy, u_arco.z); q.y += A * 0.16 * forma;
  if (u_arco2.z < 0.5) {           // franja: un haz que entra limpio por un lado y se abre y se apaga por el otro
    float u = q.x / L, v = (q.y - u_arco3.x * 0.45 * L * u * u) / (A * (1.0 + 0.38 * u)) + 0.18 * u * u;
    l = haz(v) * vetas(u, v, n) * smoothstep(-1.15, -0.35, u) * exp(-1.3 * cuad(max(u - 0.1, 0.0))) * (1.0 - smoothstep(0.9, 1.5, u));
  } else if (u_arco2.z < 1.5) {    // arco: reflejo dentro del objetivo, desenfocado y a trozos; este sí vela un poco
    vec2 c = q - vec2(0.0, L); float t = atan(q.x, L - q.y), v = (L - length(c)) / (A * 1.35), h = 0.25 + 0.95 * smoothstep(0.25, 0.75, ruido(vec2(t * 1.7 + n * 4.1, n), 35u));
    l = haz(v) * (0.80 + 0.25 * ruido(vec2(t * 14.0, v * 0.5 + n), 36u)) * h * exp(-cuad(t / 0.85)) * step(0.05 * L, length(c)); velo = 0.060;
  } else for (int i = 0; i < 7; i++) {   // destellos: manchas sueltas, cada una con su tamaño, su giro y su fuerza
    vec2 k = vec2(float(i), 3.0); uint s = uint(u_semillaArco); float a = 6.2831853 * azar(k, s), r = sqrt(azar(k + 11.0, s)), z = 0.30 + 1.0 * cuad(azar(k + 23.0, s)), largo = 1.3 + 1.7 * azar(k + 61.0, s);
    vec2 v = girar(q - L * r * vec2(cos(a), 0.7 * sin(a)), 0.7 * (azar(k + 37.0, s) - 0.5)) / (A * z * vec2(largo, 0.55)); v.y += 0.22 * v.x * v.x;
    l += haz(v.y * 1.15) * vetas(v.x * 0.6, v.y, float(i) + n) * smoothstep(1.35, 0.15, abs(v.x)) * (0.35 + 0.95 * azar(k + 51.0, s));
  }
  if (u_arco2.w > 0.5) l *= 1.0 - texture(u_mascara, enArchivo(px)).r;
  // Donde la foto ya es clara, la luz añadida no la quema.
  l *= u_arco.w * (1.0 + u_arco3.z * vec3(0.35, 0.02, -0.45)); l /= 1.0 + 0.55 * max(dot(x, vec3(0.3, 0.6, 0.1)) * (1.0 + l) - 0.45, 0.0); return x * (1.0 + l) + velo * mix(l, vec3(dot(l, vec3(0.3, 0.5, 0.2))), 0.65);
}`;

/** Luces de cristal: cada foco pequeño se abre en arcoíris a su alrededor, como con una red de difracción. */
export const CHISPAS = `#version 300 es
precision highp float;
uniform sampler2D u_entra;
uniform vec2 u_pixel;
uniform vec4 u_chispa;           // cantidad, alcance en px, giro, brazos
uniform vec2 u_chispa2;          // viveza de los colores y tono
out vec4 sale;
${ESPECTRO}
void main() {
  vec2 uv = gl_FragCoord.xy * u_pixel; vec3 y = vec3(0.0);
  for (float b = 0.0; b < u_chispa.w; b++) {
    float t = u_chispa.z + b * 6.2831853 / u_chispa.w, fuerza = 0.72 + 0.28 * cos(b * 2.1 + 0.4); vec2 d = vec2(cos(t), sin(t)) * u_pixel * u_chispa.y;
    for (float i = 0.0; i < 24.0; i++) {
      float k = (i + 0.5) / 24.0, r = 0.10 + 0.90 * k; vec3 c = mix(vec3(0.9), espectro(1.15 - 2.30 * k), u_chispa2.x * smoothstep(0.05, 0.45, k));
      y += fuerza * exp(-1.3 * k) * c * texture(u_entra, uv - d * r).rgb;
    }
  }
  sale = vec4(y * (1.0 + u_chispa2.y * vec3(0.35, 0.02, -0.45)) * u_chispa.x / 24.0, 1.0);
}`;
