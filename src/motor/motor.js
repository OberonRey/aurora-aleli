import { VERTICE, LUCES, DESENFOQUE, REVELADO, ESCENA, RAYO, PREVIO, COPIA, EFECTO, TROZO, PEGAR, REJILLA, DETALLE_H, DETALLE_V, SALIDA, MASCARA } from './shaders.js';
import { BORROSA, LADO_LOCAL, MINIMO, PASAR, RECTA, RELIEVE, aireDe, claveLocales, hayLocales, hayNitidez, mideRelieve, valoresZonas } from './locales.js';
import { cruda } from './optica.js';
import { CENTRO_ARCO, CHISPAS, PRISMAS, TALLA, TIPOS_ARCO, dentroAnillo, largoArco, mesaDe, tallaCaleido } from './prisma.js';
import { L_ALISAR, L_CERCA, L_FOCO, L_LUZ_F, L_LUZ_V, L_PUNTOS, L_REFLEJO, L_RELIEVE, L_RELUZ, L_REUNIR, L_SOMBRA, L_SUMA } from './lente.js';
import { PERFILES } from './perfiles.js';
import { A_TRABAJO, abrirTablas, balance, abrirPapeles, compensar, filtros, sobrePapel, inversa, mulM, preparar } from './curva.js';
import { PELICULAS, porId } from './peliculas.js';
import { aplicar, encuadre, lente } from './geometria.js';
import { medidas } from './marco.js';
import { N_TONO, deprimarios, tablaTono } from './tono.js';
import { AJUSTES, EFECTO_DE, activos } from './ajustes.js';
import { MODOS, ZONAS_CAPA, pila } from './capas.js';

export { AJUSTES, EFECTO_DE, activos };

export const LENTES = {
  '': { nombre: 'Ninguna' }, moderna: { nombre: 'Moderna', n: 1 }, clasica: { nombre: 'Clásica', n: 2 }, remolino: { nombre: 'Remolino', n: 3 }, formas: { nombre: 'Formas', n: 4 },
  anamorfica: { nombre: 'Anamórfica', n: 5 }, maqueta: { nombre: 'Maqueta', n: 6 }, ojo: { nombre: 'Ojo de pez', n: 7 }, petalos: { nombre: 'Pétalos', n: 8 },
};
export const FORMAS = ['burbuja', 'corazon', 'estrella', 'aro'];
export const VIDRIOS = ['', 'acanalado', 'esmerilado', ...PRISMAS];
export const CORTES = ['cuna', 'mitades', 'triangulo', 'cuadrado', 'hexagono', 'gema'];
const ZONAS_VIDRIO = ['todo', 'fondo', 'ventana', 'pintado'];
const TONO_ANAM = { azul: [0.16, 0.42, 1.6], oro: [1.5, 0.78, 0.22], limpio: [0.9, 0.95, 1.0] };
/** Lentes que necesitan saber a qué distancia está cada cosa. */
export const conDistancia = (a) => ['moderna', 'clasica', 'remolino', 'formas', 'anamorfica'].includes(a.optica);
/** Tono y croma medios de la piel en OKLab. */
export const PIEL = [0.92, 0.085];
/** Forzar el revelado sube contraste y grano; tirar los baja. Sin película no hay nada que forzar. */
const forzar = (a, k) => (a.forzado && !porId(a.pelicula).neutra ? k ** a.forzado : 1);
const linealDe = (h) => [1, 3, 5].map((i) => (parseInt(h.slice(i, i + 2), 16) / 255) ** 2.2);
const LADO_LENTE = 1600;

// Color de la luz en Rec.2020 lineal, y resolución a la que graba cada aparato.
const LUZ_SUJETO = { luna: [0.62, 0.80, 1.35], mar: [0.35, 1.05, 0.98], natural: [1.12, 0.98, 0.80] };
const NOCHE = { luna: [0.115, 0.160, 0.265], mar: [0.080, 0.170, 0.205], natural: [0.165, 0.155, 0.160] };
export const PALETAS = ['hierro', 'blanco', 'negro', 'arcoiris', 'artico', 'lava', 'nocturna'], DIGICAM = { 2001: 760, 2004: 1200, 2007: 1600 };
const LUZ_PREVIA = { calido: [1.7, 0.85, 0.35], magenta: [1.5, 0.45, 1.1], frio: [0.35, 0.85, 1.7], neutro: [1, 1, 1] };
const TIPOS_FUGA = ['borde', 'banda', 'destello', 'rollo'];
const TIPOS_MOV = ['lineal', 'zoom', 'giro'];
export const EFECTOS = {
  '': { nombre: 'Ninguno' }, vhs: { nombre: 'VHS', tipo: 1, corto: 480 }, super8: { nombre: 'Super 8', tipo: 2, corto: 720 },
  digicam: { nombre: 'Digicam', tipo: 3, corto: 1200 }, termica: { nombre: 'Térmica', tipo: 4, corto: 300 },
};

/** Lo que cambia al pasar de una capa a otra. */
const DE_CADA_CAPA = ['foto', 'mascaras', 'destinos', 'zonas', 'focoAuto', 'versionFoto', 'claveHalo', 'claveOptica', 'clavePrevia', 'claveNitidez', 'claveLente', 'claveReluz', 'claveRelieve', 'claveTono', 'hayLente', 'conOptica', 'hayRayos', 'hayTono', 'pasoHalo'];
/** De un punto del archivo (0 a 1) a su sitio en la foto encuadrada, y cómo gira una dirección (por columnas). */
function deArchivo(e, w, h) {
  const I = inversa(e.M), punto = (x, y) => { const [u, v] = aplicar(I, x * w, y * h); return [u / e.w, v / e.h]; };
  const [cx, cy] = aplicar(e.M, e.w / 2, e.h / 2), [x0, y0] = aplicar(I, cx, cy), eje = (dx, dy) => { const [x, y] = aplicar(I, cx + dx, cy + dy), r = Math.hypot(x - x0, y - y0) || 1; return [(x - x0) / r, (y - y0) / r]; };
  return { punto, gira: [...eje(1, 0), ...eje(0, 1)] };
}
const SIN_CALCULAR = { claveHalo: '', claveOptica: '', clavePrevia: '', claveNitidez: '', claveLente: '', claveReluz: '', claveRelieve: -1, claveTono: '', hayLente: false, conOptica: false, hayRayos: false, hayTono: false, pasoHalo: 1 };
const MEMORIA_CAPAS = 1.5e9;
const LADO_HALO = 1280;   // el halo se calcula siempre a este tamaño: vista y exportación coinciden
const FONDO = [0.09, 0.09, 0.09];
/** Gris que rodea la foto en pantalla; siempre sin tinte. */
export const ponerFondo = (v) => FONDO.fill(v);
let papeles;
const preparadas = new Map(PELICULAS.filter((p) => !p.datos).map((p) => [p.id, preparar(p)]));

/** Lee del disco las películas con datos. */
export async function cargarPeliculas() {
  const base = new URL('../peliculas/', import.meta.url);
  const leer = async (r) => { const x = await fetch(new URL(r, base)); if (!x.ok) throw new Error(`Falta ${r}`); return x; };
  const indice = await (await leer('indice.json')).json();
  const losPapeles = Promise.all(['papeles.json', 'papeles.bin'].map(leer)).then(async ([m, b]) => { papeles = abrirPapeles(await m.json(), await b.arrayBuffer()); });
  await Promise.all(PELICULAS.filter((p) => p.datos).map(async (p) => {
    preparadas.set(p.id, abrirTablas(indice[p.datos], await (await leer(`${p.datos}.bin`)).arrayBuffer()));
  }));
  await losPapeles;
}
/** La película de unos ajustes, sobre el papel elegido. */
const enPapel = new Map();
export function preparada(a) {
  const q = porId(a.pelicula), p = preparadas.get(q.id); if (!q.datos || !a.papel) return p;
  const k = `${q.id} ${a.papel}`; if (!enPapel.has(k)) enPapel.set(k, sobrePapel(p, q.datos, a.papel, papeles)); return enPapel.get(k);
}
/** ¿Esta película se copia en papel a color? Las diapositivas y el blanco y negro no. */
export const conPapel = (a) => { const q = porId(a.pelicula); return !!q.datos && !q.mono && !!preparadas.get(q.id)?.nc; };
/** El papel propio de la película, como nombre de la lista de papeles. */
export const papelSuyo = (a) => papeles?.base[preparadas.get(porId(a.pelicula).id)?.papel] ?? '';
export const filtroDe = (a) => (conPapel(a) && (a.filtroAm || a.filtroMa) ? filtros(a.filtroAm, a.filtroMa) : [0, 0, 0]);
// Color del velo de cada película con poca luz. A ojo, no medido: las cálidas viran a malva, las frías a verde o azul.
const VELO = { otras: [1.18, 0.86, 1.22], trigo: [1.32, 0.86, 0.92], siena: [1.32, 0.90, 0.84], feria: [1.30, 0.84, 1.00], menta: [0.78, 1.08, 1.02], barrio: [0.80, 1.10, 0.98], patio: [0.82, 1.10, 0.94], cronica: [0.80, 1.00, 1.16], mediodia: [0.80, 1.02, 1.16], estreno: [0.78, 1.02, 1.20], estudio: [0.78, 1.00, 1.24], bosque: [0.78, 1.10, 0.92], neon: [0.74, 1.02, 1.28], umbral: [0.84, 0.92, 1.50], cobalto: [0.98, 0.86, 1.36], grafito: [1, 1, 1], ceniza: [1, 1, 1], plata: [1, 1, 1], niebla: [1, 1, 1] };
const copias = new Map();
function compensada(peli, ev, p) { if (!ev || peli.neutra) return 0; const k = `${peli.id} ${p.conPapel ?? ''} ${ev}`; if (!copias.has(k)) { if (copias.size > 400) copias.clear(); copias.set(k, compensar(p, ev, !!peli.datos)); } return copias.get(k); }

/** Ambiente de una luz: cantidad, exposición, compresión de las luces y desaturación. Las recetas de antes no lo llevan. */
const horaLuz = (q) => { const m = q?.am; return m ? [(m.f ?? 100) / 100, 2 ** (m.e ?? 0) * ((q.cuarto?.f ?? 100) / 100), (m.h ?? 0) / 100, (m.d ?? 0) / 100] : [-1, 1, 0, 0]; };

export class Motor {
  constructor(lienzo) {
    this.lienzo = lienzo;
    const gl = lienzo.getContext('webgl2', {
      alpha: false, antialias: false, depth: false, stencil: false, powerPreference: 'high-performance',
    });
    if (!gl) throw new Error('Este equipo no ofrece WebGL 2, que hace falta para revelar.');
    this.gl = gl;
    this.iniciar();
  }

  iniciar() {
    const { gl } = this;
    gl.getExtension('KHR_parallel_shader_compile');
    if (!gl.getExtension('EXT_color_buffer_float')) {
      throw new Error('La tarjeta gráfica no admite la precisión de color necesaria.');
    }
    this.maximo = gl.getParameter(gl.MAX_TEXTURE_SIZE);
    this.pLuces = this.#programa(LUCES);
    this.pDesenfoque = this.#programa(DESENFOQUE);
    this.pRevelado = this.#programa(REVELADO);
    this.pEscena = this.#programa(ESCENA);
    this.pRayo = this.#programa(RAYO); this.pChispas = null;
    this.pCopia = this.#programa(COPIA);
    this.pPrevio = this.#programa(PREVIO);
    this.pEfecto = this.#programa(EFECTO);
    this.pZona = null; this.zonas = { tex: null, clave: '', v: 0, pintado: [null, null] };
    this.pTrozo = this.#programa(TROZO); this.pPegar = this.#programa(PEGAR);
    this.pLente = null; this.pCruda = {};          // las lentes se compilan la primera vez que se usan
    this.luts = new Map(); this.focoAuto = null;
    gl.bindVertexArray(gl.createVertexArray());
    this.fbo = gl.createFramebuffer();
    this.destinos = {};
    this.tablas = new Map();
    this.foto = null; this.enCapas = new Map(); this.sellos = 0; this.encuadradas = null; this.pMascara = null;
    this.claveHalo = this.claveOptica = this.clavePrevia = this.claveTono = this.claveLente = this.claveReluz = '';
    this.versionFoto = 0;
    this.perfil = null;          // corrección de la lente con la que se hizo la foto
    this.mascaras = {};
    this.vacia = this.#lisa([0, 0, 0, 0]); this.vaciaZonas = this.#capas(1, 1, 1);
  }

  #lisa(color) {
    const { gl } = this, tex = gl.createTexture();
    gl.activeTexture(gl.TEXTURE7);
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA8, 1, 1);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(color));
    return tex;
  }

  /** Varias imágenes iguales en una sola textura: gasta un solo hueco del shader. */
  #capas(w, h, n) {
    const { gl } = this, tex = gl.createTexture(); gl.activeTexture(gl.TEXTURE7); gl.bindTexture(gl.TEXTURE_2D_ARRAY, tex);
    gl.texStorage3D(gl.TEXTURE_2D_ARRAY, 1, gl.RGBA16F, w, h, n);
    for (const f of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D_ARRAY, f, gl.LINEAR);
    for (const f of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D_ARRAY, f, gl.CLAMP_TO_EDGE);
    return tex;
  }
  /** Lo pintado en cada zona, cuatro por imagen RGBA de 8 bits. null si no hay nada pintado. */
  ponerPintado(i, w, h, rgba) {
    const { gl, zonas: z } = this; if (z.pintado[i]) gl.deleteTexture(z.pintado[i]); z.pintado[i] = null; z.v++; z.sucias = true;
    if (!rgba) return;
    const tex = (z.pintado[i] = gl.createTexture()); gl.activeTexture(gl.TEXTURE7); gl.bindTexture(gl.TEXTURE_2D, tex); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA8, w, h); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, rgba);
    for (const f of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, f, gl.LINEAR);
    for (const f of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, f, gl.CLAMP_TO_EDGE);
  }
  #programasZona() { return (this.pZona ??= { rejilla: this.#programa(REJILLA), minimo: this.#programa(MINIMO), borrosa: this.#programa(BORROSA), recta: this.#programa(RECTA), relieve: this.#programa(RELIEVE), pasar: this.#programa(PASAR) }); }
  #haciaCapa(tex, capa, w, h) { const { gl } = this; gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbo); gl.framebufferTextureLayer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, tex, 0, capa); gl.viewport(0, 0, w, h); gl.disable(gl.SCISSOR_TEST); }
  /** Deja lista la textura de zonas. El relieve solo se mide al abrir la foto o al limpiar su ruido. */
  #locales(a) {
    if (!hayLocales(a)) return;
    const { gl, foto, zonas: z } = this, k = LADO_LOCAL / Math.max(foto.w, foto.h), w = Math.max(1, Math.round(foto.w * k)), h = Math.max(1, Math.round(foto.h * k)), P = this.#programasZona();
    if (!z.tex || z.w !== w || z.h !== h) { if (z.tex) gl.deleteTexture(z.tex); Object.assign(z, { tex: this.#capas(w, h, 3), w, h, clave: '', sucias: true }); }
    if (z.sucias) {
      z.sucias = false; gl.useProgram(P.pasar.prog); gl.uniform2f(P.pasar.u.u_pixel, 1 / w, 1 / h);
      for (const i of [0, 1]) { this.#textura(1, z.pintado[i] ?? this.vacia, P.pasar.u.u_entra); this.#haciaCapa(z.tex, 1 + i, w, h); gl.drawArrays(gl.TRIANGLES, 0, 3); }
    }
    const clave = JSON.stringify([foto.turno, this.clavePrevia, foto.lineal || !!porId(a.pelicula).datos]);
    if (!mideRelieve(a) || clave === z.clave) return;
    z.clave = clave; z.v++;
    // Color del velo, leído de la foto muy reducida
    const kn = 96 / Math.max(w, h), mw = Math.max(1, Math.round(w * kn)), mh = Math.max(1, Math.round(h * kn)), px = new Float32Array(mw * mh * 4);
    const rejilla = (modo, d) => { const { prog, u } = P.rejilla; gl.useProgram(prog); this.#comunes(u, a); gl.uniform3fv(u.u_aire, z.aire ?? [1, 1, 1]); gl.uniform2f(u.u_rejilla, d.w, d.h); gl.uniform1i(u.u_modo, modo); this.#hacia(d); gl.drawArrays(gl.TRIANGLES, 0, 3); return d; };
    rejilla(1, this.#destino('zona-aire', mw, mh, gl.RGBA32F)); gl.readPixels(0, 0, mw, mh, gl.RGBA, gl.FLOAT, px); z.aire = aireDe(px, mw, mh);
    const de = (n) => this.#destino(`zona-${n}`, w, h, gl.RGBA16F), pasa = (p, sale, entra, mas) => { const { prog, u } = p; gl.useProgram(prog); this.#textura(1, entra.tex, u.u_entra); gl.uniform2f(u.u_pixel, 1 / w, 1 / h); mas?.(u); this.#hacia(sale); gl.drawArrays(gl.TRIANGLES, 0, 3); return sale; };
    const borrosa = (entra, sale, s) => { for (const [x, y, e, d] of [[1, 0, entra, de('medio')], [0, 1, de('medio'), sale]]) pasa(P.borrosa, d, e, (u) => { gl.uniform1f(u.u_sigma, s); gl.uniform2f(u.u_dir, x, y); }); return sale; };
    const dir = (x, y) => (u) => gl.uniform2f(u.u_dir, x, y), base = pasa(P.minimo, de('base'), pasa(P.minimo, de('medio'), rejilla(0, de('a')), dir(1, 0)), dir(0, 1));
    const recta = (s, eps, n) => { borrosa(base, de('a'), s); pasa(P.recta, de('b'), de('a'), (u) => gl.uniform1f(u.u_sigma, eps)); return borrosa(de('b'), de(n), s); };
    const ancha = recta(LADO_LOCAL * 0.016, 0.010, 'ancha'), fina = recta(2.6, 0.0035, 'fina'), { prog, u } = P.relieve;
    gl.useProgram(prog); this.#textura(1, base.tex, u.u_entra); this.#textura(2, ancha.tex, u.u_otra); this.#textura(3, fina.tex, u.u_tercera); this.#haciaCapa(z.tex, 0, w, h); gl.drawArrays(gl.TRIANGLES, 0, 3);
    for (const n of ['a', 'b', 'base', 'medio', 'ancha', 'fina']) { gl.deleteTexture(this.destinos[`zona-${n}`].tex); delete this.destinos[`zona-${n}`]; }
  }
  #conLocales(u, a, original) {
    const { gl, zonas: z } = this, hay = !original && hayLocales(a) && !!z.tex;
    const nit = !original && hayNitidez(a); gl.uniform1f(u.u_nit, nit ? a.nitidez / 100 : 0);
    gl.activeTexture(gl.TEXTURE7); gl.bindTexture(gl.TEXTURE_2D_ARRAY, hay ? z.tex : this.vaciaZonas); gl.uniform1i(u.u_locales, 7);
    gl.uniform2f(u.u_tramos, hay ? a.luces / 100 : 0, hay ? a.sombras / 100 : 0);
    gl.uniform4f(u.u_local, a.claridad / 100, a.textura / 100, a.neblina / 100, hay ? 1 : 0);
    if (!hay) return void gl.uniform1i(u.u_nZonas, 0);
    gl.uniform3fv(u.u_aire, z.aire ?? [1, 1, 1]);
    const v = valoresZonas(a); gl.uniform1i(u.u_nZonas, v.n); if (!v.n) return;
    for (const [n, k] of [['u_zForma', 'forma'], ['u_zSitio', 'sitio'], ['u_zRango', 'rango'], ['u_zColor', 'color'], ['u_zLuz', 'luz'], ['u_zDet', 'det']]) gl.uniform4fv(u[`${n}[0]`], v[k]);
    gl.uniform1fv(u['u_zNit[0]'], nit ? v.nit : v.nit.map(() => 0));
    gl.uniformMatrix3fv(u['u_zBalance[0]'], true, v.balance);
  }
  /** Luz (0 a 1) y tinte de un punto del archivo, en las mismas unidades que usan las zonas. */
  mirarPunto(a, x, y) {
    const { gl, foto } = this, { prog, u } = this.#programasZona().rejilla, k = 300 / Math.max(foto.w, foto.h), d = this.#destino('punto', 1, 1, gl.RGBA32F), s = new Float32Array(4);
    a = pila(a)[0].a; this.#previo(a); gl.useProgram(prog); this.#comunes(u, a); gl.uniform2f(u.u_rejilla, foto.w * k, foto.h * k); gl.uniform2f(u.u_punto, x, y); gl.uniform1i(u.u_modo, 2);
    this.#hacia(d); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.FLOAT, s); return { luz: s[0], tinte: [s[1], s[2]] };
  }

  /** Máscara en coordenadas del archivo: 'retrato' (piel, ojos, cejas, labios) o 'sujeto' (forma, resplandor). */
  ponerMascara(cual, w, h, rgba) {
    const { gl } = this, previa = this.mascaras[cual];
    if (previa) gl.deleteTexture(previa.tex);
    delete this.mascaras[cual];
    if (rgba) {
      const tex = gl.createTexture();
      gl.activeTexture(gl.TEXTURE7);
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA8, w, h);
      gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, rgba);
      for (const f of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, f, gl.LINEAR);
      for (const f of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, f, gl.CLAMP_TO_EDGE);
      this.mascaras[cual] = { tex };
    }
    this.clavePrevia = ''; this.versionFoto++;
  }
  /** Mapa de cercanía de 0 a 1, en coordenadas del archivo, y la cercanía que se enfoca si no se elige otra. */
  ponerDistancia(w, h, datos, foco = null) {
    const { gl } = this, previa = this.mascaras.distancia;
    if (previa) gl.deleteTexture(previa.tex);
    delete this.mascaras.distancia; this.focoAuto = foco; this.versionFoto++;
    if (!datos) return;
    const tex = gl.createTexture();
    gl.activeTexture(gl.TEXTURE7); gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texStorage2D(gl.TEXTURE_2D, 1, gl.R16F, w, h);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, w, h, gl.RED, gl.FLOAT, datos);
    for (const f of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, f, gl.LINEAR);
    for (const f of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, f, gl.CLAMP_TO_EDGE);
    this.mascaras.distancia = { tex };
  }
  /** Hacia dónde mira cada punto: tres bytes por punto, en coordenadas del archivo. */
  ponerForma(w, h, datos) {
    const { gl } = this; if (this.mascaras.forma) gl.deleteTexture(this.mascaras.forma.tex);
    delete this.mascaras.forma; this.versionFoto++; if (!datos) return;
    const tex = gl.createTexture(); gl.activeTexture(gl.TEXTURE7); gl.bindTexture(gl.TEXTURE_2D, tex); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGB8, w, h);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, w, h, gl.RGB, gl.UNSIGNED_BYTE, datos); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4);
    for (const f of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, f, gl.LINEAR);
    for (const f of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, f, gl.CLAMP_TO_EDGE);
    this.mascaras.forma = { tex };
  }
  /** Tabla de color importada: n³ valores RGB de 16 bits. */
  ponerLut(id, n, datos) {
    if (this.luts.has(id)) return;
    const { gl } = this, tex = gl.createTexture(), f = new Float32Array(datos.length);
    for (let i = 0; i < f.length; i++) f[i] = datos[i] / 65535;
    gl.activeTexture(gl.TEXTURE7); gl.bindTexture(gl.TEXTURE_3D, tex);
    gl.texStorage3D(gl.TEXTURE_3D, 1, gl.RGB16F, n, n, n);
    gl.texSubImage3D(gl.TEXTURE_3D, 0, 0, 0, 0, n, n, n, gl.RGB, gl.FLOAT, f);
    for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_3D, k, gl.LINEAR);
    for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T, gl.TEXTURE_WRAP_R]) gl.texParameteri(gl.TEXTURE_3D, k, gl.CLAMP_TO_EDGE);
    gl.bindTexture(gl.TEXTURE_3D, null);
    this.luts.set(id, tex);
  }

  /** Medidas de la foto acabada: encuadre (w × h) y total con marco (W × H, foto en x, y). */
  salida(a) {
    const e = encuadre(a, this.foto.w, this.foto.h);
    return { ...e, ...medidas(a.marco, e.w, e.h, a.grosorMarco) };
  }

  /** Tablas de una película en la tarjeta gráfica; se suben la primera vez que se usan. */
  #tablas(p) {
    const { gl } = this, l = [[p.A, p.na], [p.B, p.nb], [p.C, p.nc]];
    if (l.every(([d]) => !d || this.tablas.has(d))) return l.map(([d]) => (d ? this.tablas.get(d) : null));
    gl.activeTexture(gl.TEXTURE7);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 2);
    for (const [datos, n] of l) {
      if (!datos || this.tablas.has(datos)) continue;
      const tex = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_3D, tex);
      gl.texStorage3D(gl.TEXTURE_3D, 1, gl.RGB16F, n, n, n);
      gl.texSubImage3D(gl.TEXTURE_3D, 0, 0, 0, 0, n, n, n, gl.RGB, gl.HALF_FLOAT, datos);
      for (const f of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_3D, f, gl.LINEAR);
      for (const f of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T, gl.TEXTURE_WRAP_R]) gl.texParameteri(gl.TEXTURE_3D, f, gl.CLAMP_TO_EDGE);
      this.tablas.set(datos, tex);
    }
    gl.bindTexture(gl.TEXTURE_3D, null);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4);
    return l.map(([d]) => (d ? this.tablas.get(d) : null));
  }

  /** Manda compilar sin esperar: la tarjeta lo hace por detrás y `#programa` recoge el resultado. */
  #lanzar(fragmento, vertice = VERTICE) {
    const { gl } = this, prog = gl.createProgram(), partes = [[gl.VERTEX_SHADER, vertice], [gl.FRAGMENT_SHADER, fragmento]].map(([tipo, texto]) => { const s = gl.createShader(tipo); gl.shaderSource(s, texto); gl.compileShader(s); gl.attachShader(prog, s); return s; });
    gl.linkProgram(prog); return { prog, partes };
  }
  #programa(fragmento, vertice, lanzado = this.#lanzar(fragmento, vertice)) {
    const { gl } = this, { prog, partes } = lanzado;
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS) && !gl.isContextLost()) throw new Error(partes.map((s) => gl.getShaderInfoLog(s)).join('') || gl.getProgramInfoLog(prog));
    for (const s of partes) gl.deleteShader(s);
    const u = {};
    const n = gl.getProgramParameter(prog, gl.ACTIVE_UNIFORMS) ?? 0;
    for (let i = 0; i < n; i++) {
      const { name } = gl.getActiveUniform(prog, i);
      u[name] = gl.getUniformLocation(prog, name);
    }
    return { prog, u };
  }

  /** Textura reutilizable; solo se vuelve a crear si cambia de tamaño. */
  #destino(nombre, w, h, formato) {
    const { gl } = this;
    const previo = this.destinos[nombre];
    if (previo && previo.w === w && previo.h === h && previo.formato === formato) return previo;
    if (previo) gl.deleteTexture(previo.tex);
    const tex = gl.createTexture();
    gl.activeTexture(gl.TEXTURE7);
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texStorage2D(gl.TEXTURE_2D, 1, formato, w, h);
    const filtro = formato === gl.RGBA32F ? gl.NEAREST : gl.LINEAR;
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filtro);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filtro);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return (this.destinos[nombre] = { tex, w, h, formato });
  }

  #hacia(destino) {
    const { gl } = this;
    gl.bindFramebuffer(gl.FRAMEBUFFER, destino ? this.fbo : null);
    if (destino) gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, destino.tex, 0);
    gl.viewport(0, 0, destino?.w ?? this.lienzo.width, destino?.h ?? this.lienzo.height);
    gl.disable(gl.SCISSOR_TEST);
  }

  #textura(unidad, tex, u) {
    const { gl } = this;
    gl.activeTexture(gl.TEXTURE0 + unidad);
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.uniform1i(u, unidad);
  }

  /**
   * Sube una foto a la tarjeta gráfica.
   *  imagen   mapa de bits de 8 bits, o { w, h, datos } con RGBA lineal de 16 bits (coma flotante)
   *  espacio  primarios de los datos: srgb, p3 o rec2020
   *  curva    primarios donde se aplica la curva de tono: los del archivo de origen
   *  lineal   true si es luz de escena (RAW); base es su exposición de partida
   */
  cargar(imagen, { espacio = 'srgb', curva = espacio, lineal = false, base = 1 } = {}) {
    const { gl } = this;
    const { datos } = imagen, w = imagen.w ?? imagen.width, h = imagen.h ?? imagen.height;
    if (this.foto) for (const t of [this.foto.tex, this.foto.previa, this.foto.limpia?.tex]) if (t) gl.deleteTexture(t);
    const tex = gl.createTexture();
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texStorage2D(gl.TEXTURE_2D, Math.floor(Math.log2(Math.max(w, h))) + 1, datos ? gl.RGBA16F : gl.SRGB8_ALPHA8, w, h);
    // Por franjas: de una vez, el navegador y la tarjeta guardan copias enteras de la foto en la memoria del PC.
    if (datos) for (let y = 0; y < h; y += 512) { gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, y, w, Math.min(512, h - y), gl.RGBA, gl.HALF_FLOAT, datos, y * w * 4); gl.flush(); }
    else {
      gl.unpackColorSpace = espacio === 'p3' ? 'display-p3' : 'srgb';
      gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, imagen);
    }
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    const desdeCurva = A_TRABAJO[curva], aCurva = inversa(desdeCurva);
    this.foto = {
      turno: (this.nFoto = (this.nFoto ?? 0) + 1),
      tex, w, h, lineal, base, desdeCurva, aCurva,
      fotoACurva: mulM(aCurva, A_TRABAJO[espacio]),
      curvaASrgb: mulM(inversa(A_TRABAJO.srgb), desdeCurva),
    };
    this.claveHalo = this.claveOptica = this.clavePrevia = ''; this.versionFoto++; this.olvidarCapas();
  }

  /** Suelta la foto y los lienzos grandes, pero conserva los programas ya compilados: volver a empezar es inmediato. */
  soltarFoto() {
    this.cargar({ w: 1, h: 1, datos: new Uint16Array(4) }, { lineal: true });
    for (const [n, d] of Object.entries(this.destinos)) if (d.w * d.h > 1e6) { this.gl.deleteTexture(d.tex); delete this.destinos[n]; }
    this.claveHalo = this.claveOptica = this.clavePrevia = this.claveTono = this.claveLente = this.claveReluz = '';
  }

  #comunes(u, a, original = false) {
    const { gl, foto } = this, e = encuadre(a, foto.w, foto.h), L = lente(this.perfil, a, foto.w, foto.h);
    this.#textura(0, (!original && foto.previa) || foto.tex, u.u_foto);
    gl.uniform2f(u.u_tam, e.w, e.h);
    gl.uniform2f(u.u_tamF, foto.w, foto.h);
    gl.uniformMatrix3fv(u.u_mapa, true, e.M);
    gl.uniform1i(u.u_remuestra, a.angulo || a.perspV || a.perspH || a.aspecto || L ? 1 : 0);
    gl.uniform1i(u.u_lente, L ? 1 : 0);
    if (L) {
      gl.uniform4f(u.u_dist, L.q[0], L.q[1], L.q[2], L.q[3]);
      gl.uniform1f(u.u_dist4, L.q[4]);
      gl.uniform3fv(u.u_tcaR, L.tcaR); gl.uniform3fv(u.u_tcaB, L.tcaB); gl.uniform3fv(u.u_vin, L.vin);
      gl.uniform3f(u.u_radios, L.radio, L.radioVin, L.escala);
    }
    gl.uniform4f(u.u_tonal, 0, 0, a.vineta / 100, (a.preexp / 100) ** 1.5 * 0.22);
    gl.uniform2f(u.u_puntas, a.blancos / 100, a.negros / 100);
    gl.uniform3fv(u.u_tonoPre, LUZ_PREVIA[a.tonoPre] ?? LUZ_PREVIA.neutro);
    gl.uniformMatrix3fv(u.u_fotoACurva, true, foto.fotoACurva);
    gl.uniformMatrix3fv(u.u_curvaATrabajo, true, foto.desdeCurva);
    gl.uniform1i(u.u_lineal, foto.lineal ? 1 : 0);
    gl.uniform1f(u.u_base, foto.base);
    gl.uniformMatrix3fv(u.u_balance, true, balance(a.temperatura, a.tinte));
    gl.uniform1i(u.u_camara, porId(a.pelicula).datos ? 1 : 0);
    gl.uniform1f(u.u_exposicion, 2 ** a.exposicion);
    gl.uniform1f(u.u_contraste, 2 ** (a.contraste / 125) * forzar(a, 1.13));
    this.#textura(12, this.mascaras.sujeto?.tex ?? this.vacia, u.u_mascara);
    this.#conLocales(u, a, original);
  }
  #conCruda(u, exacta) {
    const { gl } = this;
    gl.uniform1i(u.u_conOptica, this.conOptica ? 1 : 0);
    this.#textura(13, (this.conOptica && exacta?.tex) || this.vacia, u.u_cruda);
    this.#textura(14, this.conOptica ? this.destinos['cruda-baja'].tex : this.vacia, u.u_crudaBaja);
  }
  #pasoCruda(q, esperar = true) {
    const k = [+q.lente, q.vidrio, +q.ojo, +q.arco].join('-'); if (this.pCruda[k]?.u) return this.pCruda[k];
    const lanzado = this.pCruda[k] ?? this.#lanzar(cruda(q)); return (this.pCruda[k] = esperar ? this.#programa(null, null, lanzado) : lanzado);
  }
  /** Al abrir el apartado de prismas se preparan todos, para que elegir uno no dé un tirón. */
  prepararPrismas(a) {
    const q = { lente: !!this.hayLente, ojo: a.optica === 'ojo' }, arco = a.arcoiris > 0; if (this.gl.isContextLost()) return;
    for (const v of PRISMAS) this.#pasoCruda({ ...q, vidrio: VIDRIOS.indexOf(v), arco }, false);
    this.#pasoCruda({ ...q, vidrio: Math.max(0, VIDRIOS.indexOf(a.vidrio)), arco: true }, false);
  }
  /** Escena con lentes, vidrios y luces, en la luz original de la foto. */
  #cruda(a, nombre, w, h, { paso, desp = [0, 0], origen = [0, 0], alto = 0 }) {
    const { gl } = this, e = encuadre(a, this.foto.w, this.foto.h), hay = this.hayLente, ojo = a.optica === 'ojo', tipo = VIDRIOS.indexOf(a.vidrio), arco = a.arcoiris > 0;
    const { prog, u } = this.#pasoCruda({ lente: hay, vidrio: tipo, ojo, arco }), lado = Math.max(e.w, e.h), d = this.#destino(nombre, w, h, gl.RGBA16F);
    gl.useProgram(prog); this.#comunes(u, a);
    gl.uniform2f(u.u_desp, desp[0], desp[1]); gl.uniform2f(u.u_origen, origen[0], origen[1]); gl.uniform1f(u.u_paso, paso); gl.uniform1f(u.u_alto, alto);
    this.#textura(13, hay ? this.destinos.lente.tex : this.vacia, u.u_capaLente);
    this.#conReluz(u, a);
    gl.uniform4f(u.u_lenteFx, hay ? 1 : 0, lado / LADO_LENTE, ojo ? 0.15 + (a.fuerzaOjo / 100) * 1.15 : 0, a.ojoRedondo ? 1 : 0);
    gl.uniform4f(u.u_vidrio, tipo, lado * (tipo === 1 ? 0.006 + 0.075 * (a.anchoVidrio / 100) ** 1.5 : 0.004 + 0.03 * (a.anchoVidrio / 100)), a.fuerzaVidrio / 100, (a.giroVidrio * Math.PI) / 180);
    const [vx, vy] = a.centroVidrio ?? [0.5, 0.5];
    gl.uniform4f(u.u_vidrio2, vx * e.w, vy * e.h, (a.tamVidrio / 100) * Math.min(e.w, e.h) * (tipo > 2 ? 0.85 : 0.6), tipo > 2 ? (a.sujetoVidrio ? 1 : 0) : ZONAS_VIDRIO.indexOf(a.zonaVidrio));
    gl.uniform1i(u.u_corteVidrio, CORTES.indexOf(a.corteVidrio));
    if (tipo > 2) {
      const t = tipo === 5 ? tallaCaleido(a.corteVidrio) : TALLA[a.corteVidrio] ?? TALLA.hexagono;
      gl.uniform4f(u.u_prisma, a.arcoVidrio / 100, a.bordeVidrio / 100, a.transpVidrio / 100, a.dosLados ? 1 : 0); gl.uniform4f(u.u_talla, t.n, mesaDe(a), t.borde, t.giro); gl.uniform1i(u.u_anillo, a.corteVidrio === 'gema' ? 1 : 0);
      gl.uniform4f(u.u_prisma2, a.luzPrisma / 100, a.satPrisma / 100, a.tonoPrisma / 100, a.veloPrisma / 50); gl.uniform4f(u.u_prisma3, a.filoPrisma / 50, (a.centroPrisma / 100) * 0.9 * Math.min(e.w, e.h), a.opPrisma / 100, 2 ** (-a.escalaPrisma / 200));
      gl.uniform4f(u.u_prisma4, a.vidrio === 'anillo' ? dentroAnillo(a) : a.copiasPrisma, a.balancePrisma / 100, a.ondasPrisma / 100, a.caePrisma / 100);
    }
    if (arco) {
      const [x, y] = a.centroArco ?? CENTRO_ARCO, m = Math.min(e.w, e.h);
      gl.uniform4f(u.u_arco, x * e.w, y * e.h, (a.giroArco * Math.PI) / 180, (a.arcoiris / 100) ** 1.3 * 4.2);
      gl.uniform4f(u.u_arco2, m * largoArco(a.largoArco), m * (0.012 + 0.0030 * a.anchoArco), TIPOS_ARCO.indexOf(a.tipoArco), a.arcoDetras ? 1 : 0); gl.uniform1i(u.u_semillaArco, a.semillaArco); gl.uniform1f(u.u_colorArco, a.colorArco / 100); gl.uniform3f(u.u_arco3, a.curvaArco / 100, a.vetasArco / 50, a.tonoArco / 100);
    }
    this.#hacia(d); gl.drawArrays(gl.TRIANGLES, 0, 3); return d;
  }

  /** Ruido, manchas, retrato y detalle fino: se aplican al archivo entero y se guardan hasta que cambien. */
  #previo(a) {
    const foto0 = this.foto;
    const conMascara = this.mascaras.retrato && (a.piel || a.ojos || a.cejas || a.labios);
    const ia = a.ruidoIA > 0 && foto0.limpia ? a.ruidoIA : 0;
    const nit = hayNitidez(a) && [a.radioNitidez, a.lisasNitidez], hace = ia || a.ruidoLuz || a.ruidoColor || nit || a.manchas?.length || conMascara;
    const clave = hace ? JSON.stringify([ia, foto0.limpia?.turno, a.ruidoLuz, a.ruidoColor, a.manchas, conMascara && [a.piel, a.ojos, a.cejas, a.labios, a.colorLabios, a.caras]]) : 'no';
    // Cambiar solo el radio o lo que se protege no rehace lo demás.
    if (clave === this.clavePrevia && (!nit || (this.foto.previa && nit.join() === this.claveNitidez))) return;
    if (clave === this.clavePrevia && this.foto.previa) return this.#detalle(nit);
    this.clavePrevia = clave; this.claveHalo = this.claveOptica = '';
    const { gl, foto } = this;
    if (!hace) { if (foto.previa) { gl.deleteTexture(foto.previa); foto.previa = null; } return; }
    const escala = foto.lineal ? foto.base * 1.4 : 1, lado = Math.max(foto.w, foto.h);
    if (conMascara) {
      const k = Math.min(1, 2048 / lado), w = Math.round(foto.w * k), h = Math.round(foto.h * k);
      const copia = this.#destino('piel', w, h, gl.RGBA16F), { prog, u } = this.pCopia;
      gl.useProgram(prog);
      this.#textura(0, foto.tex, u.u_foto);
      gl.uniform2f(u.u_pixel, 1 / w, 1 / h);
      gl.uniform1f(u.u_lod, Math.max(0, Math.log2(1 / k)));
      gl.uniform1f(u.u_escala, escala);
      this.#hacia(copia); gl.drawArrays(gl.TRIANGLES, 0, 3);
      const cara = Math.max(...(a.caras ?? []).map((c) => c[2] * foto.w), lado * 0.08) * k;
      this.#desenfocar(copia, 'fina', w, h, cara * 0.008);
      this.#desenfocar(copia, 'ancha', w, h, cara * 0.05);
    }
    if (!foto.previa) {
      foto.previa = gl.createTexture();
      gl.activeTexture(gl.TEXTURE7); gl.bindTexture(gl.TEXTURE_2D, foto.previa);
      gl.texStorage2D(gl.TEXTURE_2D, Math.floor(Math.log2(lado)) + 1, gl.RGBA16F, foto.w, foto.h);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
      for (const f of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, f, gl.CLAMP_TO_EDGE);
    }
    const { prog, u } = this.pPrevio;
    gl.useProgram(prog);
    this.#textura(0, foto.tex, u.u_foto);
    this.#textura(1, this.mascaras.retrato?.tex ?? this.vacia, u.u_mascara);
    this.#textura(2, conMascara ? this.destinos.fina.tex : this.vacia, u.u_fina);
    this.#textura(3, conMascara ? this.destinos.ancha.tex : this.vacia, u.u_ancha);
    this.#textura(4, ia ? foto.limpia.tex : this.vacia, u.u_limpia);
    gl.uniform2f(u.u_ia, ia / 100, foto.limpia?.cruda ? 2 : foto.limpia?.medio ? 1 : 0);
    gl.uniform2f(u.u_tamF, foto.w, foto.h);
    gl.uniform1f(u.u_escala, escala);
    gl.uniform2f(u.u_detalle, a.ruidoLuz / 100, a.ruidoColor / 100);
    gl.uniform4f(u.u_retrato, ...(conMascara ? [a.piel, a.ojos, a.cejas, a.labios].map((v) => v / 100) : [0, 0, 0, 0]));
    const c = [1, 3, 5].map((i) => (parseInt(a.colorLabios.slice(i, i + 2), 16) / 255) ** 2.2);
    const S = A_TRABAJO.srgb, propio = foto.lineal ? [0, 3, 6].map((i) => S[i] * c[0] + S[i + 1] * c[1] + S[i + 2] * c[2]) : c;
    gl.uniform3fv(u.u_labios, propio.map((v) => Math.max(0, v) ** (1 / 2.2)));
    const m = (a.manchas ?? []).slice(0, 48);
    gl.uniform1i(u.u_nManchas, m.length);
    if (m.length) {
      gl.uniform3fv(u['u_manchas[0]'], m.flatMap(([x, y, r]) => [x * foto.w, y * foto.h, r * lado]));
      gl.uniform2fv(u['u_parches[0]'], m.flatMap(([, , , x, y]) => [x * foto.w, y * foto.h]));
    }
    this.#hacia({ tex: foto.previa, w: foto.w, h: foto.h });
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.activeTexture(gl.TEXTURE7); gl.bindTexture(gl.TEXTURE_2D, foto.previa);
    gl.generateMipmap(gl.TEXTURE_2D);
    this.claveNitidez = ''; if (nit) this.#detalle(nit);
  }
  /** Mide el detalle fino en el alfa de la foto, por franjas: así no hace falta otra copia entera en la memoria. */
  #detalle([radio, lisas]) {
    const { gl, foto } = this, { w, h } = foto, M = Math.ceil(radio * 2.5), S = 512, P = (this.pDetalle ??= [this.#programa(DETALLE_H), this.#programa(DETALLE_V)]), escala = foto.lineal ? foto.base * 1.4 : 1;
    this.claveNitidez = [radio, lisas].join();
    for (let y = 0; y < h; y += S) {
      const d = this.#destino('franja', w, S + 2 * M, gl.RGBA16F), desde = y - M, alto = Math.min(S, h - y);
      for (const [i, { prog, u }] of P.entries()) {
        gl.useProgram(prog); this.#textura(0, i ? d.tex : foto.previa, u.u_foto); gl.uniform1f(u.u_radio, radio); gl.uniform1f(u.u_desde, desde);
        if (!i) { gl.uniform2f(u.u_tamF, w, h); gl.uniform1f(u.u_escala, escala); this.#hacia(d); } else { gl.uniform1f(u.u_lisas, lisas / 100); this.#hacia({ tex: foto.previa, w, h }); gl.enable(gl.SCISSOR_TEST); gl.scissor(0, y, w, alto); gl.colorMask(false, false, false, true); }
        gl.drawArrays(gl.TRIANGLES, 0, 3); gl.colorMask(true, true, true, true); gl.disable(gl.SCISSOR_TEST);
      }
    }
    gl.deleteTexture(this.destinos.franja.tex); delete this.destinos.franja;
    gl.activeTexture(gl.TEXTURE7); gl.bindTexture(gl.TEXTURE_2D, foto.previa); gl.generateMipmap(gl.TEXTURE_2D);
  }

  /** Halo de luz. Se rehace solo si cambia algo que influye en él. */
  #halo(a) {
    const { gl, foto } = this;
    const geo = this.#geometria(a);
    this.#luces(a); this.#lente(a, geo);
    this.conOptica = this.hayLente || !!a.reluz || !!a.vidrio || a.arcoiris > 0 || a.optica === 'ojo';
    const clave = JSON.stringify([hayLocales(a) && [claveLocales(a), this.zonas.v], a.exposicion, a.contraste, a.luces, a.sombras, a.blancos, a.negros, a.forzado, a.temperatura, a.tinte, a.radioHalo, !!porId(a.pelicula).datos, geo, this.claveLente, this.claveReluz, a.optica === 'ojo' && [a.fuerzaOjo, a.ojoRedondo], a.vidrio && [a.vidrio, a.anchoVidrio, a.fuerzaVidrio, a.giroVidrio, a.zonaVidrio, a.corteVidrio, a.centroVidrio, a.tamVidrio, a.arcoVidrio, a.bordeVidrio, a.transpVidrio, a.dosLados, a.sujetoVidrio, this.versionFoto], a.arcoiris && [a.arcoiris, a.tipoArco, a.centroArco, a.giroArco, a.largoArco, a.anchoArco, a.colorArco, a.semillaArco, a.arcoDetras, this.versionFoto]]);
    if (clave !== this.claveHalo) {
      this.claveHalo = clave; this.claveOptica = '';
      const e = encuadre(a, foto.w, foto.h);
      const paso = Math.max(1, Math.max(e.w, e.h) / LADO_HALO);
      const w = Math.max(1, Math.round(e.w / paso)), h = Math.max(1, Math.round(e.h / paso));
      const w4 = Math.max(1, Math.ceil(w / 4)), h4 = Math.max(1, Math.ceil(h / 4));
      if (this.conOptica) { const L = LADO_LENTE / Math.max(e.w, e.h); this.#cruda(a, 'cruda-baja', Math.max(1, Math.round(e.w * L)), Math.max(1, Math.round(e.h * L)), { paso: 1 / L }); }
      const luces = this.#destino('luces', w, h, gl.R16F);
      gl.useProgram(this.pLuces.prog);
      this.#comunes(this.pLuces.u, a); this.#conCruda(this.pLuces.u);
      gl.uniform1f(this.pLuces.u.u_paso, paso);
      this.#hacia(luces);
      gl.drawArrays(gl.TRIANGLES, 0, 3);

      const sigma = ((foto.lado ?? Math.max(foto.w, foto.h)) / paso * 0.0030 * a.radioHalo) / 100;
      this.#desenfocar(luces, 'cerca', w, h, sigma);
      this.#desenfocar(this.destinos.cerca, 'lejos', w4, h4, (sigma * 3.6) / 4);
      this.pasoHalo = paso;
    }
    const luces = this.hayLente && (a.optica === 'anamorfica' || a.optica === 'clasica');
    this.hayRayos = !!a.estrella || a.chispas > 0 || luces;
    if (!a.niebla && !this.hayRayos) return;
    const optica = [!!a.niebla, a.estrella, a.puntas, a.largoEstrella, a.giroEstrella, a.chispas, a.brazosChispa, a.largoChispa, a.giroChispa, luces && [a.optica, a.destello, a.reflejo, a.tonoAnam, a.haloClasica]].join();
    if (optica === this.claveOptica) return;
    this.claveOptica = optica;
    const { w, h } = this.destinos.luces;
    if (a.niebla) {
      const n = this.#escena(a, 'niebla-0', Math.ceil(w / 4), Math.ceil(h / 4), this.pasoHalo * 4, 0);
      this.#desenfocar(n, 'niebla', n.w, n.h, Math.max(n.w, n.h) * 0.028);
    }
    if (this.hayRayos) {
      this.#hacia(this.#destino('rayos', w, h, gl.RGBA16F)); gl.clearColor(0, 0, 0, 1); gl.clear(gl.COLOR_BUFFER_BIT);
      const puntos = (a.estrella || a.chispas) && this.#escena(a, 'puntos', w, h, this.pasoHalo, 1);
      if (a.estrella) this.#rayos(a, puntos);
      if (a.chispas) this.#chispas(a, puntos);
      if (luces) this.#destellos(a);
    }
  }
  #geometria(a) { return [a.giro, a.voltear, a.angulo, a.perspV, a.perspH, a.aspecto, a.recorte, a.lente, a.distorsion, a.aberracion, a.vinLente]; }

  /** Textura de luces y ambiente para los sombreadores que la leen. */
  #conReluz(u, a) {
    const { gl } = this, m = a.reluz?.am, c = (x, k = 1) => this.#colorLuz(x ?? '#ffffff').map((v) => v * k), q = a.reluz?.cuarto;
    this.#textura(14, a.reluz ? this.destinos.reluz.tex : this.vacia, u.u_reluz); gl.uniform1i(u.u_conReluz, a.reluz ? 1 : 0);
    gl.uniform4f(u.u_hora, ...horaLuz(a.reluz)); if (!m) return;
    gl.uniform1f(u.u_horaLod, Math.max(0, Math.log2((this.foto.ancho ?? this.foto.w) / this.foto.w * Math.max(this.foto.w, this.foto.h) / 40)));
    const tinte = c(q?.c); gl.uniform3fv(u.u_horaSombra, c(m.s).map((v, i) => v * tinte[i])); gl.uniform3fv(u.u_horaLuz, c(m.l).map((v, i) => v * tinte[i]));
  }
  #colorLuz(c) { const v = linealDe(c), y = 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2], t = v.map((x) => (x * 0.85 + y * 0.15) / Math.max(y, 0.12)), S = A_TRABAJO.srgb; return [0, 3, 6].map((i) => S[i] * t[0] + S[i + 1] * t[1] + S[i + 2] * t[2]); }

  /** Luces añadidas: cuánto multiplica cada punto del archivo la luz que ya tenía. */
  #luces(a) {
    const { gl, foto } = this, q = a.reluz; if (!q) { this.claveReluz = ''; return; }
    const clave = JSON.stringify([q, this.versionFoto]); if (clave === this.claveReluz) return;
    this.claveReluz = clave; this.#compilarLentes();
    const L = Math.max(foto.w, foto.h), P = this.pLente, M = this.mascaras, real = (foto.ancho ?? foto.w) / foto.w, mide = (lado) => { const k = Math.min(1, lado / L); return [Math.round(foto.w * k), Math.round(foto.h * k)]; };
    const col = (c) => this.#colorLuz(c), doble = !!q.am;
    const E = M.encuadre, l = (q.luces ?? []).filter((x) => !x.apagada).slice(0, 4).map((x) => { const [X, Y] = E ? E.punto(x.x, x.y) : [x.x, x.y], t = ((x.ang ?? 0) * Math.PI) / 180, c = Math.cos(t), s = Math.sin(t), g = E?.gira ?? [1, 0, 0, 1]; return { ...x, x: X, y: Y, dir: [g[0] * c + g[2] * s, g[1] * c + g[3] * s] }; });
    const pasa = ({ prog, u }, nombre, w, h, F, mas) => {
      gl.useProgram(prog); this.#textura(0, foto.tex, u.u_foto); this.#textura(1, M.distancia?.tex ?? this.vacia, u.u_distancia); this.#textura(12, M.sujeto?.tex ?? this.vacia, u.u_mascara);
      gl.uniform2f(u.u_pixel, 1 / w, 1 / h); gl.uniform2f(u.u_medida, foto.w / L, foto.h / L); gl.uniform1i(u.u_n, l.length);
      if (l.length && nombre !== 'relieve') {
        gl.uniform4fv(u['u_sitio[0]'], l.flatMap((x) => [x.x, x.y, (x.z / 100) * 1.1 - 0.05, 0.10 + (x.t / 100) * 0.85]));
        gl.uniform4fv(u['u_color[0]'], l.flatMap((x) => [...col(x.c), (x.f / 100) ** 1.6 * 6.5]));
        gl.uniform4fv(u['u_barra[0]'], l.flatMap((x) => [x.barra ? 1 : 0, ...x.dir, ((x.largo ?? 40) / 100) * 0.6]));
        gl.uniform1fv(u['u_dureza[0]'], l.map((x) => (x.s ?? 50) / 100));
      }
      mas?.(u); const d = this.#destino(nombre, w, nombre === 'reluz' && doble ? h * 2 : h, F); this.#hacia(d); gl.drawArrays(gl.TRIANGLES, 0, 3); return d;
    };
    const [w, h] = mide(1920), [w2, h2] = mide(720), lod = (lado) => Math.max(0, Math.log2((real * L) / lado));
    if (this.claveRelieve !== this.versionFoto || !this.destinos.relieve) { this.claveRelieve = this.versionFoto; pasa(P.relieve, 'relieve', w, h, gl.RGBA16F, (u) => { this.#textura(2, M.forma?.tex ?? this.vacia, u.u_forma); gl.uniform1i(u.u_hayMapa, M.distancia ? 1 : 0); gl.uniform1i(u.u_hayForma, M.forma ? 1 : 0); gl.uniform1f(u.u_lod, lod(1920)); gl.uniformMatrix2fv(u.u_gira, false, E?.gira ?? [1, 0, 0, 1]); }); }
    const relieve = this.destinos.relieve, sombra = l.length ? pasa(P.sombra, 'sombras', w2, h2, gl.RGBA8, (u) => this.#textura(3, relieve.tex, u.u_relieve)) : null;
    pasa(P.reluz, 'reluz', w, h, gl.RGBA16F, (u) => {
      this.#textura(3, relieve.tex, u.u_relieve); this.#textura(4, sombra?.tex ?? this.vacia, u.u_sombra); gl.uniform2f(u.u_pixelSombra, 1 / w2, 1 / h2);
      gl.uniform1f(u.u_lodLuz, lod(30)); gl.uniform1f(u.u_lodPunto, lod(1920)); gl.uniform1f(u.u_escala, foto.lineal ? foto.base : 1);
      gl.uniform4f(u.u_cuarto, ...col(q.cuarto?.c ?? '#ffffff'), 0.03 + 0.97 * ((q.cuarto?.f ?? 100) / 100)); gl.uniform4f(u.u_fondo, ...col(q.fondo?.c ?? '#ffffff'), ((q.fondo?.f ?? 0) / 100) ** 1.3 * 2);
      gl.uniform1f(u.u_mitad, doble ? h : 0); gl.uniform4f(u.u_hora, ...horaLuz(q)); gl.uniform4f(u.u_puntos, ...col(q.am?.pc ?? '#ffb46a'), ((q.am?.p ?? 0) / 100) * 1.6); if (l.length) gl.uniform1fv(u['u_velo[0]'], l.map((x) => ((x.v ?? 0) / 100) ** 1.5 * 0.9 * ((x.f ?? 45) / 60)));
    });
  }
  #compilarLentes() {
    this.pLente ??= { foco: this.#programa(L_FOCO), puntos: this.#programa(L_PUNTOS), cerca: this.#programa(L_CERCA), reunir: this.#programa(L_REUNIR), alisar: this.#programa(L_ALISAR), luz: this.#programa(L_LUZ_F, L_LUZ_V), reflejo: this.#programa(L_REFLEJO), suma: this.#programa(L_SUMA), reluz: this.#programa(L_RELUZ), relieve: this.#programa(L_RELIEVE), sombra: this.#programa(L_SOMBRA) };
  }
  /** Foto desenfocada con la lente elegida. Se rehace solo si cambia algo suyo: la exposición no le afecta. */
  #lente(a, geo) {
    const { gl, foto } = this, tipo = LENTES[a.optica]?.n ?? 0; this.hayLente = false;
    const mide = conDistancia(a) && !!(this.mascaras.distancia || this.mascaras.sujeto);
    if (!tipo || tipo === 7 || (!mide && tipo !== 6 && tipo !== 8) || (!a.desenfoque && tipo !== 5 && tipo !== 2)) { this.claveLente = ''; return; }
    this.hayLente = true;
    const camara = !!porId(a.pelicula).datos, clave = JSON.stringify([geo, a.optica, a.desenfoque, a.foco, a.margenFoco, a.brilloLente, a.formaLente, a.centroLente, a.radioPetalo, a.anchoMaqueta, a.giroMaqueta, camara, this.claveReluz, this.versionFoto, this.clavePrevia]);
    if (clave === this.claveLente) return;
    this.claveLente = clave; this.#compilarLentes();
    const P = this.pLente, e = encuadre(a, foto.w, foto.h), paso = Math.max(e.w, e.h) / LADO_LENTE, w = Math.max(8, Math.round(e.w / paso)), h = Math.max(8, Math.round(e.h / paso)), F = gl.RGBA16F;
    const radio = Math.max(0.01, (a.desenfoque / 100) ** 1.3 * 0.046 * LADO_LENTE), asp = e.w / e.h, [cx, cy] = a.centroLente ?? [0.5, 0.5];
    const forma = (u) => { gl.uniform1i(u.u_tipoLente, tipo); gl.uniform1i(u.u_forma, FORMAS.indexOf(a.formaLente)); gl.uniform2f(u.u_centro, cx, cy); gl.uniform1f(u.u_aspecto, asp); };
    const pasa = (p, d, entra, mas) => { const { prog, u } = p; gl.useProgram(prog); gl.uniform2f(u.u_pixel, 1 / d.w, 1 / d.h); gl.uniform1f(u.u_radio, radio); if (entra) this.#textura(1, entra.tex, u.u_entra); mas?.(u); this.#hacia(d); gl.drawArrays(gl.TRIANGLES, 0, 3); return d; };
    const foco = this.#destino('lente-foco', w, h, F), puntos = this.#mips('lente-puntos', w, h);
    gl.useProgram(P.foco.prog); this.#comunes(P.foco.u, a); this.#conReluz(P.foco.u, a);
    { const { u } = P.foco; this.#textura(1, this.mascaras.distancia?.tex ?? this.vacia, u.u_distancia); gl.uniform1f(u.u_paso, paso); gl.uniform1f(u.u_radio, radio); forma(u);
      gl.uniform4f(u.u_foco, a.foco ?? this.focoAuto ?? 1, (a.margenFoco / 100) * 0.6, this.mascaras.distancia ? 1 : 0, a.foco == null ? 1 : 0);
      gl.uniform4f(u.u_zonaLente, cx, cy, tipo === 6 ? (a.anchoMaqueta / 100) * 1.0 : (a.radioPetalo / 100) * 0.9, (a.giroMaqueta * Math.PI) / 180); }
    this.#hacia(foco); gl.drawArrays(gl.TRIANGLES, 0, 3);
    const brillo = tipo === 2 ? 0.35 : a.brilloLente / 100;
    pasa(P.puntos, puntos, foco, (u) => gl.uniform1f(u.u_umbral, (camara || foto.lineal ? 0.8 : 1.5) * (1 - 0.45 * brillo)));
    const reducir = (t) => { gl.activeTexture(gl.TEXTURE7); gl.bindTexture(gl.TEXTURE_2D, t.tex); gl.generateMipmap(gl.TEXTURE_2D); };
    reducir(puntos);
    // Los destellos salen solo de luces de verdad, no de una pared al sol.
    if (tipo === 5) reducir(pasa(P.puntos, this.#mips('lente-focos', w, h), foco, (u) => gl.uniform1f(u.u_umbral, foto.lineal ? Math.max(1.2, 0.42 * foto.base) : camara ? 1.25 : 2.6)));
    const tw = Math.ceil(w / 16), th = Math.ceil(h / 16), c1 = pasa(P.cerca, this.#destino('lente-c1', tw, th, gl.R16F), foco, (u) => gl.uniform1i(u.u_ensancha, 0)), c2 = pasa(P.cerca, this.#destino('lente-c2', tw, th, gl.R16F), c1, (u) => gl.uniform1i(u.u_ensancha, 1));
    const reunida = pasa(P.reunir, this.#destino('lente-1', w, h, F), foco, (u) => { forma(u); this.#textura(2, puntos.tex, u.u_puntos); this.#textura(3, c2.tex, u.u_cercania); });
    const fin = pasa(P.alisar, this.#destino('lente', w, h, F), reunida);
    // Las luces, una a una y sumadas
    const { prog, u } = P.luz, rw = Math.ceil(w / 2), rh = Math.ceil(h / 2);
    gl.useProgram(prog); forma(u); this.#textura(1, foco.tex, u.u_entra); this.#textura(2, puntos.tex, u.u_puntos);
    gl.uniform2f(u.u_pixel, 1 / w, 1 / h); gl.uniform2i(u.u_rejilla, rw, rh); gl.uniform1f(u.u_brillo, 1 + brillo ** 2 * (foto.lineal ? 20 : 55));
    this.#hacia(fin); gl.enable(gl.BLEND); gl.blendFuncSeparate(gl.ONE, gl.ONE, gl.ZERO, gl.ONE);
    gl.drawArrays(gl.POINTS, 0, rw * rh); gl.disable(gl.BLEND);
  }
  /** Textura con versiones reducidas. */
  #mips(nombre, w, h) {
    const { gl } = this, previo = this.destinos[nombre]; if (previo?.w === w && previo.h === h) return previo;
    if (previo) gl.deleteTexture(previo.tex);
    const tex = gl.createTexture(); gl.activeTexture(gl.TEXTURE7); gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texStorage2D(gl.TEXTURE_2D, 6, gl.RGBA16F, w, h);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    for (const f of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, f, gl.CLAMP_TO_EDGE);
    return (this.destinos[nombre] = { tex, w, h, formato: gl.RGBA16F });
  }
  /** Rayo horizontal y reflejo de la anamórfica, o halo suave de la clásica. */
  #destellos(a) {
    const { gl } = this, P = this.pLente, p = this.destinos[a.optica === 'anamorfica' ? 'lente-focos' : 'lente-puntos'], fin = this.destinos.rayos, ev = 2 ** a.exposicion;
    const sumar = (prog, f) => { gl.useProgram(prog.prog); f(prog.u); this.#hacia(fin); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.disable(gl.BLEND); };
    if (a.optica === 'clasica') {
      const g = (a.haloClasica / 100) ** 1.4; if (!g) return;
      for (const [n, s, k] of [['velo-1', 0.006, 1.3], ['velo-2', 0.02, 1.2], ['velo-3', 0.06, 1.3]]) { const d = this.#destino(`${n}-0`, p.w >> 2, p.h >> 2, gl.RGBA16F); gl.useProgram(P.suma.prog); this.#textura(1, p.tex, P.suma.u.u_entra); gl.uniform2f(P.suma.u.u_pixel, 1 / d.w, 1 / d.h); gl.uniform3f(P.suma.u.u_peso, 1, 1, 1); this.#hacia(d); gl.drawArrays(gl.TRIANGLES, 0, 3); this.#desenfocar(d, n, d.w, d.h, d.w * s); sumar(P.suma, (u) => { this.#textura(1, this.destinos[n].tex, u.u_entra); gl.uniform2f(u.u_pixel, 1 / fin.w, 1 / fin.h); gl.uniform3f(u.u_peso, ...[1.05, 0.95, 0.82].map((c) => c * g * k * ev)); }); }
      return;
    }
    const t = TONO_ANAM[a.tonoAnam] ?? TONO_ANAM.limpio, f = (a.destello / 100) ** 1.4 * ev, { prog, u } = this.pRayo;
    if (f) {
      const x = this.#destino('rayo-1', p.w, p.h, gl.RGBA16F), y = this.#destino('rayo-2', p.w, p.h, gl.RGBA16F), largo = p.w * (0.06 + 0.30 * (a.destello / 100));
      for (const s of [1, -1]) {
        let entra = p; gl.useProgram(prog); gl.uniform1f(u.u_caida, 0.02 ** (1 / largo));
        for (const [salto, d] of [[1, x], [4, y], [16, x], [64, y], [256, null]]) {
          const q = d ?? fin; this.#textura(1, entra.tex, u.u_entra); gl.uniform2f(u.u_pixel, 1 / q.w, 1 / q.h); gl.uniform2f(u.u_dir, (s * q.w) / p.w, 0);
          gl.uniform1f(u.u_salto, salto); gl.uniform3f(u.u_peso, ...(d ? [1, 1, 1] : t.map((c) => c * f * 0.13)));
          this.#hacia(q); if (!d) { gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); }
          gl.drawArrays(gl.TRIANGLES, 0, 3); entra = d;
        }
        gl.disable(gl.BLEND);
      }
    }
    if (a.reflejo) sumar(P.reflejo, (v) => { this.#textura(2, p.tex, v.u_puntos); gl.uniform2f(v.u_pixel, 1 / fin.w, 1 / fin.h); gl.uniform3f(v.u_peso, ...t.map((c) => (0.35 + 0.65 * c) * (a.reflejo / 100) ** 1.5 * 0.9 * ev)); });
  }

  /**
   * Quita el ruido con IA, trozo a trozo. `ejecutar(datos, lado)` recibe y devuelve RGB de 16 bits.
   * `sigue()` permite cancelar. En la opción `medio` se limpia a mitad de tamaño y vuelve el detalle claro.
   */
  /** Pone como versión limpia un RAW revelado sin ruido, del mismo tamaño que la foto. */
  ponerLimpia({ w, h, datos }) {
    const { gl, foto } = this; if (w !== foto.w || h !== foto.h) throw new Error('La foto limpia no coincide con la abierta.');
    const tex = gl.createTexture(); gl.activeTexture(gl.TEXTURE7); gl.bindTexture(gl.TEXTURE_2D, tex); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA16F, w, h); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, w, h, gl.RGBA, gl.HALF_FLOAT, datos);
    for (const f of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, f, gl.NEAREST);
    for (const f of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, f, gl.CLAMP_TO_EDGE);
    if (foto.limpia) gl.deleteTexture(foto.limpia.tex);
    foto.limpia = { tex, cruda: true, turno: ++this.versionFoto }; this.clavePrevia = '';
  }
  async limpiar(ejecutar, { medio = false, avance = () => {}, sigue = () => true } = {}) {
    const { gl, foto } = this, T = 256, B = 16, U = T - 2 * B, k = medio ? 2 : 1, w = Math.max(T, Math.ceil(foto.w / k)), h = Math.max(T, Math.ceil(foto.h / k)), tex = gl.createTexture(), escala = foto.lineal ? foto.base * 1.4 : 1;
    gl.activeTexture(gl.TEXTURE7); gl.bindTexture(gl.TEXTURE_2D, tex); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGB10_A2, w, h);
    for (const f of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, f, gl.LINEAR);
    for (const f of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, f, gl.CLAMP_TO_EDGE);
    const nx = Math.ceil(w / U), ny = Math.ceil(h / U), leido = new Uint16Array(T * T * 4), rgb = new Uint16Array(T * T * 3); let hechos = 0;
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
      if (!sigue() || this.foto !== foto) { gl.deleteTexture(tex); return false; }
      const x = i * U - B, y = j * U - B, d = this.#destino('trozo', T, T, gl.RGBA16F), { prog, u } = this.pTrozo;
      gl.useProgram(prog); this.#textura(0, foto.tex, u.u_foto); gl.uniform2f(u.u_pixel, 1 / w, 1 / h); gl.uniform2f(u.u_desp, x, y); gl.uniform1f(u.u_lod, k - 1); gl.uniform1f(u.u_escala, escala);
      this.#hacia(d); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.readPixels(0, 0, T, T, gl.RGBA, gl.HALF_FLOAT, leido);
      for (let q = 0; q < T * T; q++) { rgb[q * 3] = leido[q * 4]; rgb[q * 3 + 1] = leido[q * 4 + 1]; rgb[q * 3 + 2] = leido[q * 4 + 2]; }
      const y1 = await ejecutar(rgb, T);
      if (!sigue() || this.foto !== foto) { gl.deleteTexture(tex); return false; }
      const v = this.#destino('trozo-limpio', T, T, gl.RGBA16F), out = new Uint16Array(T * T * 4);
      for (let q = 0; q < T * T; q++) { out[q * 4] = y1[q * 3]; out[q * 4 + 1] = y1[q * 3 + 1]; out[q * 4 + 2] = y1[q * 3 + 2]; }
      gl.activeTexture(gl.TEXTURE7); gl.bindTexture(gl.TEXTURE_2D, v.tex); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, T, T, gl.RGBA, gl.HALF_FLOAT, out);
      gl.useProgram(this.pPegar.prog); this.#textura(0, v.tex, this.pPegar.u.u_foto); gl.uniform2f(this.pPegar.u.u_desp, x, y);
      this.#hacia({ tex, w, h }); gl.enable(gl.SCISSOR_TEST); gl.scissor(i * U, j * U, U, U); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.disable(gl.SCISSOR_TEST);
      avance(++hechos / (nx * ny));
    }
    if (foto.limpia) gl.deleteTexture(foto.limpia.tex);
    foto.limpia = { tex, medio, turno: ++this.versionFoto }; this.clavePrevia = ''; return true;
  }
  #escena(a, nombre, w, h, paso, puntos) {
    const { gl } = this, { prog, u } = this.pEscena, d = this.#destino(nombre, w, h, gl.RGBA16F);
    gl.useProgram(prog);
    this.#comunes(u, a); this.#conCruda(u);
    this.#textura(1, this.destinos.lejos.tex, u.u_lejos);
    gl.uniform1f(u.u_paso, paso);
    gl.uniform1i(u.u_puntos, puntos);
    this.#hacia(d);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    return d;
  }
  /** Luces de cristal: los focos se abren en colores. El desenfoque previo une las muestras de cada brazo. */
  #chispas(a, puntos) {
    const { gl } = this, { w, h } = puntos, lado = Math.max(w, h), largo = lado * (0.03 + 0.22 * (a.largoChispa / 100)), { prog, u } = (this.pChispas ??= this.#programa(CHISPAS));
    this.#desenfocar(puntos, 'chispa', w, h, Math.max(0.8, largo * 0.016));
    gl.useProgram(prog); this.#textura(1, this.destinos.chispa.tex, u.u_entra); gl.uniform2f(u.u_pixel, 1 / w, 1 / h); gl.uniform4f(u.u_chispa, (a.chispas / 100) ** 1.3 * 2.4, largo, (a.giroChispa * Math.PI) / 180, a.brazosChispa); gl.uniform2f(u.u_chispa2, a.colorChispa / 100, a.tonoChispa / 100);
    this.#hacia(this.destinos.rayos); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.disable(gl.BLEND);
  }
  /** Filtro de estrella: cada brazo se alarga en cuatro pasadas cortas. */
  #rayos(a, puntos) {
    const { gl } = this, { prog, u } = this.pRayo, { w, h } = puntos;
    const fin = this.destinos.rayos, x = this.#destino('rayo-1', w, h, gl.RGBA16F), y = this.#destino('rayo-2', w, h, gl.RGBA16F);
    const sol = a.puntas > 8, brazos = a.puntas, largo = Math.max(w, h) * (0.02 + 0.16 * (a.largoEstrella / 100));
    gl.useProgram(prog);
    gl.uniform2f(u.u_pixel, 1 / w, 1 / h);
    for (let i = 0; i < brazos; i++) {
      const t = (a.giroEstrella * Math.PI) / 180 + (i * 2 * Math.PI) / brazos, corto = sol && i % 2 ? 0.45 : 1;
      gl.uniform2f(u.u_dir, Math.cos(t), Math.sin(t));
      gl.uniform1f(u.u_caida, 0.012 ** (1 / (largo * corto)));
      let entra = puntos;
      for (const [salto, d] of [[1, x], [4, y], [16, x], [64, null]]) {
        this.#textura(1, entra.tex, u.u_entra);
        gl.uniform1f(u.u_salto, salto);
        { const q = d ? 1 : 0.24 * (a.estrella / 100); gl.uniform3f(u.u_peso, q, q, q); }
        this.#hacia(d ?? fin);
        if (!d) { gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); }
        gl.drawArrays(gl.TRIANGLES, 0, 3);
        entra = d;
      }
      gl.disable(gl.BLEND);
    }
  }

  #desenfocar(entra, sale, w, h, sigma) {
    const { gl } = this;
    const { prog, u } = this.pDesenfoque;
    const F = entra.formato === gl.R16F ? gl.R16F : gl.RGBA16F;
    const medio = this.#destino(`${sale}-medio`, w, h, F);
    const fin = this.#destino(sale, w, h, F);
    gl.useProgram(prog);
    gl.uniform1f(u.u_sigma, Math.max(0.3, sigma));
    gl.uniform2f(u.u_pixel, 1 / w, 1 / h);
    for (const [de, a, dx, dy] of [[entra, medio, 1 / w, 0], [medio, fin, 0, 1 / h]]) {
      this.#textura(1, de.tex, u.u_entra);
      gl.uniform2f(u.u_dir, dx, dy);
      this.#hacia(a);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    }
  }

  /**
   * Revela en el destino indicado (null = pantalla). `marco` deja sitio al marco; `capa` es una
   * imagen del tamaño del destino que se pone encima.
   */
  #revelar(a, destino, v) {
    const l = pila(a), corte = v.corte ?? -1;
    if (l.length === 1 || corte >= 1e8 || v.verZona >= 0) return this.#una(l[0].a, destino, v);
    const nivel = this.#entradas(l, v), fin = l.at(-1);
    if (corte > 0) this.#una(l[0].a, destino, { ...v, corte: 1e9 });
    this.#en(this.enCapas.get(fin.id + nivel), () => this.#una(fin.a, destino, { ...v, corte: -1, desde: Math.max(0, corte), mezcla: fin }));
  }

  // ---- Capas: cada una vuelve a revelar el resultado de la anterior, con el motor entero ----
  /** Trabaja un momento con la foto, las máscaras y los cálculos de una capa. */
  #en(ctx, f) {
    const antes = {}; for (const k of DE_CADA_CAPA) { antes[k] = this[k]; this[k] = ctx[k]; }
    try { return f(); } finally { for (const k of DE_CADA_CAPA) { ctx[k] = this[k]; this[k] = antes[k]; } }
  }
  #contexto(clave) {
    let x = this.enCapas.get(clave);
    if (!x) this.enCapas.set(clave, (x = { clave, sello: 0, entrada: '', foto: null, mascaras: {}, destinos: {}, zonas: { tex: null, clave: '', v: 0, pintado: [null, null] }, versionFoto: 0, ...SIN_CALCULAR }));
    return x;
  }
  #soltarCapa(x) {
    const { gl } = this; if (x.foto) gl.deleteTexture(x.foto.tex);
    for (const d of Object.values(x.destinos)) gl.deleteTexture(d.tex); if (x.zonas.tex) gl.deleteTexture(x.zonas.tex);
    this.enCapas.delete(x.clave);
  }
  #soltarNivel(nivel) { for (const x of [...this.enCapas.values()]) if (x.clave.endsWith(nivel)) this.#soltarCapa(x); }
  /** Las máscaras del archivo, vistas a través del encuadre: las capas trabajan con la foto ya recortada. */
  #mascarasDeCapa(a) {
    const clave = JSON.stringify([this.versionFoto, this.foto.turno, this.#geometria(a)]), q = (this.encuadradas ??= { clave: '', v: 0 }); if (q.clave === clave) return q;
    q.clave = clave; q.v = ++this.sellos; const { gl, foto } = this, e = encuadre(a, foto.w, foto.h); q.encuadre = deArchivo(e, foto.w, foto.h);
    const P = (this.pMascara ??= this.#programa(MASCARA));
    for (const [n, lado, F] of [['sujeto', 2048, gl.RGBA8], ['distancia', 1280, gl.R16F], ['forma', 1280, gl.RGBA8]]) {
      if (!this.mascaras[n]) { q[n] = null; continue; }
      const k = Math.min(1, lado / Math.max(e.w, e.h)), d = this.#destino(`capa-${n}`, Math.max(1, Math.round(e.w * k)), Math.max(1, Math.round(e.h * k)), F);
      gl.useProgram(P.prog); this.#comunes(P.u, a); this.#textura(12, this.mascaras[n].tex, P.u.u_mascara); gl.uniform1f(P.u.u_paso, 1 / k); this.#hacia(d); gl.drawArrays(gl.TRIANGLES, 0, 3); q[n] = { tex: d.tex };
    }
    return q;
  }
  /**
   * Deja lista la foto que recibe cada capa, al tamaño que pide la vista, y devuelve ese nivel.
   * Al acercarse haría falta entera: mientras `afinar` la prepara por bloques, se usa la pequeña.
   */
  #entradas(l, v) {
    const { foto } = this, e = encuadre(l[0].a, foto.w, foto.h), L = Math.max(e.w, e.h), vista = Math.max(this.lienzo.width, this.lienzo.height);
    const bajo = Math.min(L, this.maximo, Math.max(2048, Math.min(4096, Math.round(vista * 1.6))));
    if (v.nivel) { this.#construir(l, e, v.nivel, Math.min(L, v.lado)); return v.nivel; }
    if (v.completo) { this.#construir(l, e, 'alto', Math.min(L, this.maximo), true); return 'alto'; }
    if (L / v.paso > bajo * 1.02) { const alto = this.#ladoAlto(l, e); if (this.#faltan(l, e, 'alto', alto) < 0) return 'alto'; this.pendiente = true; }
    this.#construir(l, e, 'bajo', bajo); return 'bajo';
  }
  /** Lado de las fotos intermedias en pantalla: enteras mientras quepan en la memoria de la tarjeta. */
  #ladoAlto(l, e) { const pide = (l.length - 1) * e.w * e.h * 10.7; return Math.min(Math.max(e.w, e.h) * Math.min(1, Math.sqrt(MEMORIA_CAPAS / pide)), this.maximo); }
  /** Pone al día qué recibe cada capa y dice desde cuál hay que rehacer, o -1 si está todo. */
  #faltan(l, e, nivel, lado) {
    const m = this.#mascarasDeCapa(l[0].a), { foto } = this; let clave = JSON.stringify([this.versionFoto, foto.turno, foto.limpia?.turno, this.zonas.v]);
    const k = lado / Math.max(e.w, e.h), W = Math.max(1, Math.round(e.w * k)), H = Math.max(1, Math.round(e.h * k));
    for (let i = 1; i < l.length; i++) {
      const x = this.#contexto(l[i].id + nivel); clave = `${clave}|${l[i - 1].clave}`;
      if (x.entrada !== clave || x.mascarasV !== m.v) { Object.assign(x, SIN_CALCULAR, { entrada: clave, mascarasV: m.v, sello: ++this.sellos, mascaras: { sujeto: m.sujeto, distancia: m.distancia, forma: m.forma, encuadre: m.encuadre }, focoAuto: this.focoAuto }); x.versionFoto = x.sello; x.zonas.clave = ''; }
      clave = `s${x.sello}`;
    }
    // Basta con tener lista la última: las de abajo solo hacen falta para rehacerla.
    const lista = (i) => { const x = this.#contexto(l[i].id + nivel); return !!x.foto && x.foto.turno === x.sello && x.foto.ancho === W && x.foto.alto === H; };
    if (lista(l.length - 1)) return -1;
    let i = l.length - 1; while (i > 1 && !lista(i - 1)) i--; return i;
  }
  #construir(l, e, nivel, lado, soltar = false) { for (const _ of this.#porBloques(l, e, nivel, lado, soltar)); }
  *#porBloques(l, e, nivel, lado, soltar) {
    const { gl } = this, n = this.#faltan(l, e, nivel, lado); if (n < 0) return;
    const k = lado / Math.max(e.w, e.h), W = Math.max(1, Math.round(e.w * k)), H = Math.max(1, Math.round(e.h * k)), B = Math.max(W, H) <= 4096 ? 4096 : 2048;
    for (let i = n; i < l.length; i++) {
      const x = this.#contexto(l[i].id + nivel), antes = i > 1 && this.#contexto(l[i - 1].id + nivel), sello = x.sello, tex = this.#entera(x, W, H);
      for (let y0 = 0; y0 < H; y0 += B) for (let x0 = 0; x0 < W; x0 += B) {
        const d = this.#destino('bloque-capa', Math.min(B, W - x0), Math.min(B, H - y0), gl.RGBA16F), v = { paso: e.w / W, desp: [x0, y0], marco: false, trama: 0, perfil: 'capa' };
        if (antes) this.#en(antes, () => this.#una(l[i - 1].a, d, { ...v, mezcla: l[i - 1] })); else this.#una(l[0].a, d, v);
        this.#hacia(d); gl.activeTexture(gl.TEXTURE7); gl.bindTexture(gl.TEXTURE_2D, tex); gl.copyTexSubImage2D(gl.TEXTURE_2D, 0, x0, y0, 0, 0, d.w, d.h);
        yield;
      }
      gl.activeTexture(gl.TEXTURE7); gl.bindTexture(gl.TEXTURE_2D, tex); gl.generateMipmap(gl.TEXTURE_2D);
      const { foto } = this; x.foto = { tex, ancho: W, alto: H, w: e.w, h: e.h, lado: Math.max(foto.w, foto.h), turno: sello, lineal: false, base: 1, previa: null, desdeCurva: foto.desdeCurva, aCurva: foto.aCurva, curvaASrgb: foto.curvaASrgb, fotoACurva: mulM(foto.aCurva, A_TRABAJO.srgb) };
      if (soltar && antes?.foto) { gl.deleteTexture(antes.foto.tex); antes.foto = null; }
    }
    if (nivel === 'alto') { gl.deleteTexture(this.destinos['bloque-capa'].tex); delete this.destinos['bloque-capa']; }
  }
  /** Textura para la foto que recibe una capa, con sus versiones reducidas. */
  #entera(x, W, H) {
    const { gl } = this; if (x.foto?.ancho === W && x.foto.alto === H) { x.foto.turno = -1; return x.foto.tex; }
    if (x.foto) { gl.deleteTexture(x.foto.tex); x.foto = null; }
    const tex = gl.createTexture(); gl.activeTexture(gl.TEXTURE7); gl.bindTexture(gl.TEXTURE_2D, tex); gl.texStorage2D(gl.TEXTURE_2D, Math.floor(Math.log2(Math.max(W, H))) + 1, gl.RGBA16F, W, H);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    for (const f of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, f, gl.CLAMP_TO_EDGE);
    return tex;
  }
  /** Prepara las capas a todo su detalle, poco a poco. Devuelve true si terminó y toca volver a pintar. */
  async afinar(a, sigue = () => true) {
    const { foto } = this, l = pila(a); if (!foto || l.length === 1) return false;
    const e = encuadre(l[0].a, foto.w, foto.h);
    for (const _ of this.#porBloques(l, e, 'alto', this.#ladoAlto(l, e), false)) { this.gl.flush(); await new Promise((r) => setTimeout(r)); if (!sigue() || this.foto !== foto || this.gl.isContextLost()) return false; }
    return true;
  }
  /** Olvida las capas que ya no existen. */
  olvidarCapas(ids = []) { for (const x of [...this.enCapas.values()]) if (!ids.some((i) => x.clave.startsWith(i))) this.#soltarCapa(x); }
  #mezcla(u, c) {
    const { gl } = this; gl.uniform4f(u.u_mezclaCapa, c ? 1 : 0, c ? c.op / 100 : 1, c ? Math.max(0, MODOS.findIndex(([k]) => k === c.modo)) : 0, c ? Math.max(0, ZONAS_CAPA.findIndex(([k]) => k === c.zona)) : 0);
  }
  #desde(x, destino) { if (!x) return; const { gl } = this, W = destino?.w ?? this.lienzo.width, H = destino?.h ?? this.lienzo.height; gl.enable(gl.SCISSOR_TEST); gl.scissor(x, 0, Math.max(0, W - x), H); }

  /** Una sola capa: revelado completo y, si lo lleva, el efecto de cámara. */
  #una(a, destino, v) {
    this.#previo(a);
    this.#locales(a);
    this.#halo(a);
    const efecto = EFECTOS[a.efecto], corte = v.corte ?? -1;
    if (!efecto?.tipo || corte >= 1e8) return this.#foto(a, destino, v);
    const { gl } = this, e = encuadre(a, this.foto.w, this.foto.h), k = (a.efecto === 'digicam' ? DIGICAM[a.modeloDigi] : efecto.corto) / Math.min(e.w, e.h);
    const w = Math.max(1, Math.round(e.w * k)), h = Math.max(1, Math.round(e.h * k));
    const baja = this.#destino('baja', w, h, gl.RGBA16F);
    this.#foto(a, baja, { paso: 1 / k, trama: 0, marco: false });      // la mezcla con lo de abajo se hace al ampliar
    if (corte > 0) this.#foto(a, destino, { ...v, corte: 1e9 });
    const { prog, u } = this.pEfecto, m = v.marco === false ? { x: 0, y: 0 } : this.salida(a);
    gl.useProgram(prog);
    this.#textura(0, baja.tex, u.u_baja);
    this.#capa(u, v.capa);
    gl.uniform2f(u.u_tam, e.w, e.h); gl.uniform2f(u.u_tamB, w, h); gl.uniform2f(u.u_origen, m.x, m.y);
    gl.uniform2f(u.u_desp, ...(v.desp ?? [0, 0])); gl.uniform1f(u.u_paso, v.paso);
    gl.uniform1f(u.u_alto, destino ? 0 : this.lienzo.height);
    gl.uniform1f(u.u_fuerza, a.fuerzaEfecto / 100);
    gl.uniform3fv(u.u_fondo, FONDO);
    gl.uniform1i(u.u_tipo, efecto.tipo); gl.uniform1i(u.u_trama, v.trama ?? 1); this.#perfil(u, v.perfil);
    gl.uniform1f(u.u_semilla, a.semillaFuga); gl.uniform1i(u.u_modelo, a.efecto === 'digicam' ? a.modeloDigi : PALETAS.indexOf(a.paleta));
    this.#textura(1, (v.mezcla && this.foto.tex) || this.vacia, u.u_foto); this.#textura(12, this.mascaras.sujeto?.tex ?? this.vacia, u.u_mascara); this.#mezcla(u, v.mezcla);
    this.#hacia(destino); this.#desde(Math.max(corte, v.desde ?? 0, 0), destino);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.disable(gl.SCISSOR_TEST);
  }
  #perfil(u, k) { const { gl } = this, p = PERFILES[k]; gl.uniform1i(u.u_perfil, k === 'capa' ? 3 : p?.n ?? 0); gl.uniformMatrix3fv(u.u_aPerfil, true, p?.m ?? PERFILES.p3.m); }
  #capa(u, capa) {
    const { gl } = this;
    gl.uniform1i(u.u_conCapa, capa ? 1 : 0);
    if (!capa) return this.#textura(8, this.vacia, u.u_capa);
    const d = this.#destino('capa', capa.width, capa.height, gl.RGBA8);
    this.#textura(8, d.tex, u.u_capa);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
    gl.unpackColorSpace = 'srgb';
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, gl.RGBA, gl.UNSIGNED_BYTE, capa);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
  }
  #tono(a, u) {
    const { gl } = this, clave = JSON.stringify([a.niveles, a.curvas, a.ruedas]);
    if (clave !== this.claveTono) {
      this.claveTono = clave;
      const t = tablaTono(a);
      this.hayTono = !!t;
      if (t) {
        const d = this.#destino('tono', N_TONO, 1, gl.RGBA16F);
        gl.activeTexture(gl.TEXTURE7); gl.bindTexture(gl.TEXTURE_2D, d.tex);
        gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, N_TONO, 1, gl.RGBA, gl.FLOAT, t);
      }
    }
    gl.uniform1i(u.u_conTono, this.hayTono ? 1 : 0);
    this.#textura(9, this.hayTono ? this.destinos.tono.tex : this.vacia, u.u_tono);
    const conColor = a.vibranza || a.pielTono || a.pielSat || a.pielLuz || a.pielIgual || a.primarios;
    gl.uniform1i(u.u_conColor, conColor ? 1 : 0);
    if (conColor) {
      gl.uniform2f(u.u_vibra, a.vibranza / 100, (a.primarios?.[6] ?? 0) / 100);
      gl.uniform4f(u.u_piel, a.pielTono / 100, a.pielSat / 100, a.pielLuz / 100, a.pielIgual / 100);
      gl.uniform2fv(u.u_pielRef, a.pielRef ?? PIEL); gl.uniformMatrix3fv(u.u_primarios, true, deprimarios(a.primarios));
    }
    gl.uniform1i(u.u_conMezcla, a.mezcla ? 1 : 0);
    if (a.mezcla) gl.uniform3fv(u['u_mezcla[0]'], a.mezcla.flat().map((x) => x / 100));
  }

  #foto(a, destino, { paso, desp = [0, 0], corte = -1, trama = 1, avisos = false, marco = true, capa = null, verZona = -1, perfil = 'srgb', desde = 0, mezcla = null }) {
    const { gl, foto, destinos } = this;
    const { prog, u } = this.pRevelado;
    const peli = porId(a.pelicula), p = preparada(a);
    const m = marco ? this.salida(a) : { x: 0, y: 0 }, alto = destino ? 0 : this.lienzo.height;
    const exacta = this.conOptica && corte < 1e8 ? this.#cruda(a, 'cruda', destino?.w ?? this.lienzo.width, destino?.h ?? alto, { paso, desp, origen: [m.x, m.y], alto }) : null;
    gl.useProgram(prog);
    this.#comunes(u, a, corte >= 1e8); this.#conCruda(u, exacta);
    gl.uniform2f(u.u_origen, m.x, m.y);
    this.#capa(u, capa);
    gl.uniform1i(u.u_limita, a.limita ? 1 : 0);      // al recortar se ve dónde acaba la foto
    this.#tono(a, u);
    this.#textura(10, a.niebla ? destinos.niebla.tex : this.vacia, u.u_niebla);
    this.#textura(11, this.hayRayos ? destinos.rayos.tex : this.vacia, u.u_rayos);
    const lut = a.lut && this.luts.get(a.lut);
    gl.activeTexture(gl.TEXTURE15); gl.bindTexture(gl.TEXTURE_3D, lut || null); gl.uniform1i(u.u_lut, 15);
    gl.uniform1i(u.u_conLut, lut ? 1 : 0); gl.uniform1f(u.u_fuerzaLut, a.fuerzaLut / 100);
    gl.uniform4f(u.u_optica, a.niebla / 100, this.hayRayos ? 1 : 0, (a.movimiento / 100) * 0.22, a.resplandor / 100);
    const t = (a.anguloMov * Math.PI) / 180;
    gl.uniform3f(u.u_mov, TIPOS_MOV.indexOf(a.tipoMov), Math.cos(t), -Math.sin(t));
    // Hasta la 0.5.0 la figura de luz era un tono más, «silueta».
    gl.uniform1i(u.u_silueta, a.figuraLuz === 'luz' || a.tonoResplandor === 'silueta' ? 1 : 0); gl.uniform3fv(u.u_tonoLuz, LUZ_SUJETO[a.tonoResplandor] ?? LUZ_SUJETO.luna); gl.uniform3fv(u.u_tonoNoche, (NOCHE[a.tonoResplandor] ?? NOCHE.luna).map((v) => v * (peli.id === 'neutra' ? 1 : 1.9)));      // el papel fotográfico hunde las sombras
    gl.uniform4f(u.u_fuga, (a.fuga / 100) ** 1.5 * 0.75, TIPOS_FUGA.indexOf(a.tipoFuga), a.semillaFuga, 0);
    this.#textura(1, destinos.luces.tex, u.u_luces);
    this.#textura(2, destinos.cerca.tex, u.u_cerca);
    this.#textura(3, destinos.lejos.tex, u.u_lejos);
    gl.uniform2f(u.u_desp, desp[0], desp[1]);
    gl.uniform1f(u.u_paso, paso);
    gl.uniform1f(u.u_alto, destino ? 0 : this.lienzo.height);
    gl.uniform1f(u.u_corte, corte);
    gl.uniform3fv(u.u_fondo, FONDO);
    this.#perfil(u, perfil); gl.uniform1i(u.u_trama, trama); gl.uniform1i(u.u_avisos, avisos ? 1 : 0); gl.uniform1i(u.u_verZona, corte < 1e8 ? verZona : -1);
    gl.uniformMatrix3fv(u.u_trabajoACurva, true, foto.aCurva);
    gl.uniformMatrix3fv(u.u_curvaASrgb, true, foto.curvaASrgb);
    gl.uniform1i(u.u_neutra, p.neutra ? 1 : 0);
    gl.uniform1f(u.u_copia, a.copia); gl.uniform2f(u.u_negativo, 2 ** a.negativo, compensada(peli, a.negativo, p)); gl.uniform4f(u.u_velo, ...(VELO[peli.id] ?? VELO.otras), p.neutra || (peli.datos && !p.nc) ? 0 : a.negativo);
    gl.uniform1f(u.u_intensidad, a.intensidad / 100);
    gl.uniform1f(u.u_saturacion, 1 + a.saturacion / 100);
    gl.uniform1f(u.u_halo, peli.halo * (a.halo / 100) * 0.10);
    const lado = foto.lado ?? Math.max(foto.w, foto.h);
    if (peli.neutra) gl.uniform3f(u.u_grano, (a.granoSolo / 100) * 0.030, ((a.tamGrano / 100) * lado) / 3400, 0.18);
    else gl.uniform3f(u.u_grano, peli.grano[0] * (a.grano / 100) * forzar(a, 1.28) * (a.negativo < 0 ? 1 - 0.28 * a.negativo : 1 - 0.06 * a.negativo) * (peli.datos ? 0.026 : 0.17),
      (peli.grano[1] * (a.tamGrano / 100) * lado) / 3400, peli.grano[2] * 0.35);
    gl.uniform1i(u.u_datos, peli.datos ? 1 : 0);
    const tablas = peli.datos ? this.#tablas(p) : [null, null, null];
    ['u_tA', 'u_tB', 'u_tC'].forEach((n, i) => {       // siempre en su unidad: no puede compartirla con una 2D
      gl.activeTexture(gl.TEXTURE4 + i);
      gl.bindTexture(gl.TEXTURE_3D, tablas[i]);
      gl.uniform1i(u[n], 4 + i);
    });
    if (peli.datos) {
      gl.uniform1i(u.u_conPapel, p.nc ? 1 : 0);
      gl.uniform2fv(u.u_rLuz, p.luz);
      gl.uniform2fv(u.u_rPapel, p.papelLuz ?? [0, 1]);
      gl.uniform3fv(u.u_dMin, p.densidad[0]);
      gl.uniform3fv(u.u_dMax, p.densidad[1]);
      gl.uniform1f(u.u_ajuste, p.ajuste); gl.uniform3fv(u.u_filtro, filtroDe(a)); gl.uniform4fv(u.u_escaner, p.escaner ?? [0, 0, 0, 1]);
    } else if (!p.neutra) {
      gl.uniformMatrix3fv(u.u_sens, true, p.sens);
      gl.uniformMatrix3fv(u.u_acop, true, p.acop);
      for (const n of ['vel', 'gamma', 'luz', 'escala', 'negro']) gl.uniform3fv(u[`u_${n}`], p[n]);
      gl.uniform2fv(u.u_pie, p.pie);
      gl.uniform2fv(u.u_hombro, p.hombro);
      gl.uniform1f(u.u_papel, p.papel);
    }
    this.#mezcla(u, mezcla);
    this.#hacia(destino); this.#desde(desde, destino);
    gl.drawArrays(gl.TRIANGLES, 0, 3); gl.disable(gl.SCISSOR_TEST);
  }

  /** Pinta la foto. Devuelve true si se ve de momento con menos detalle y conviene llamar a `afinar`. */
  pintar(a, vista) { this.pendiente = false; if (!this.foto) return false; if (this.enCapas.size) this.olvidarCapas(pila(a).map((c) => c.id)); this.#revelar(a, null, vista); return this.pendiente; }

  /** Versión pequeña en píxeles RGBA de 8 bits, para miniaturas e histograma. */
  miniatura(a, lado) {
    const { gl, foto } = this, e = encuadre(a, foto.w, foto.h);
    const paso = Math.max(e.w, e.h) / lado;
    const w = Math.max(1, Math.round(e.w / paso)), h = Math.max(1, Math.round(e.h / paso));
    this.#revelar(a, this.#destino('mini', w, h, gl.RGBA8), { paso, marco: false, nivel: 'mini', lado: lado * 1.5 });
    const datos = new Uint8ClampedArray(w * h * 4);
    gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, datos);
    return new ImageData(datos, w, h);
  }

  /**
   * Foto acabada por bloques. `bits` 8 o 16. `escala` 1 es el tamaño completo.
   * `capa(x, y, w, h, escala)` dibuja el marco y los textos de cada bloque.
   * `nitidez` ([radio, cantidad]) marca el detalle de la foto ya acabada, a su tamaño final.
   */
  async *exportar(a, bits, { escala = 1, capa, nitidez, perfil = 'srgb' } = {}) {
    const { gl } = this, m = this.salida(a), W = Math.max(1, Math.round(m.W * escala)), H = Math.max(1, Math.round(m.H * escala));
    const lado = bits === 16 ? 1024 : 2048, M = nitidez ? 3 : 0;      // con nitidez, cada bloque lee un poco de sus vecinos
    for (let y = 0; y < H; y += lado) {
      for (let x = 0; x < W; x += lado) {
        const w = Math.min(lado, W - x), h = Math.min(lado, H - y);
        const d = this.#destino('bloque', w, h, bits === 16 ? gl.RGBA32F : gl.RGBA8);
        if (nitidez) {
          const b = this.#destino('bloque-ancho', w + 2 * M, h + 2 * M, bits === 16 ? gl.RGBA32F : gl.RGBA16F), { prog, u } = (this.pSalida ??= this.#programa(SALIDA));
          this.#revelar(a, b, { paso: 1 / escala, desp: [x - M, y - M], trama: 0, completo: true, perfil, capa: capa?.(x - M, y - M, b.w, b.h, escala) });
          gl.useProgram(prog); this.#textura(0, b.tex, u.u_foto); gl.uniform4i(u.u_limites, Math.max(0, M - x), Math.max(0, M - y), Math.min(b.w, W - x + M) - 1, Math.min(b.h, H - y + M) - 1);
          gl.uniform2i(u.u_margen, M, M); gl.uniform2i(u.u_sitio, x, y); gl.uniform2f(u.u_nit, ...nitidez); gl.uniform1i(u.u_trama, bits === 16 ? 0 : 1); this.#hacia(d); gl.drawArrays(gl.TRIANGLES, 0, 3);
        } else this.#revelar(a, d, { paso: 1 / escala, desp: [x, y], completo: true, perfil, trama: bits === 16 ? 0 : 1, capa: capa?.(x, y, w, h, escala) });
        const datos = bits === 16 ? new Float32Array(w * h * 4) : new Uint8ClampedArray(w * h * 4);
        gl.readPixels(0, 0, w, h, gl.RGBA, bits === 16 ? gl.FLOAT : gl.UNSIGNED_BYTE, datos);
        yield { x, y, w, h, datos, W, H };
        await new Promise((r) => setTimeout(r));   // deja respirar a la interfaz
      }
    }
    for (const x of this.enCapas.values()) { const d = x.destinos.capa; if (d) { gl.deleteTexture(d.tex); delete x.destinos.capa; } }
    this.#soltarNivel('alto');
    for (const n of ['bloque', 'bloque-ancho', 'capa']) if (this.destinos[n]) { gl.deleteTexture(this.destinos[n].tex); delete this.destinos[n]; }
  }
}
