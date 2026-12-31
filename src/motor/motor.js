import { VERTICE, LUCES, DESENFOQUE, REVELADO, ESCENA, RAYO, PREVIO, COPIA, EFECTO } from './shaders.js';
import { A_TRABAJO, abrirTablas, balance, inversa, mulM, preparar } from './curva.js';
import { PELICULAS, porId } from './peliculas.js';
import { encuadre, lente } from './geometria.js';
import { medidas } from './marco.js';
import { N_TONO, tablaTono } from './tono.js';

export const AJUSTES = Object.freeze({
  pelicula: 'jara', intensidad: 100,
  exposicion: 0, contraste: 0, copia: 0,
  temperatura: 0, tinte: 0, saturacion: 0,
  grano: 100, tamGrano: 100, halo: 100, radioHalo: 100,
  luces: 0, sombras: 0, vineta: 0,
  ruidoLuz: 0, ruidoColor: 0, nitidez: 0,
  giro: 0, voltear: false, angulo: 0, perspV: 0, perspH: 0, recorte: null, proporcion: '',
  lente: false, distorsion: 0, aberracion: 0, vinLente: 0,
  curvas: null, ruedas: null, mezcla: null,
  niebla: 0, estrella: 0, puntas: 4, largoEstrella: 50, giroEstrella: 45,
  movimiento: 0, tipoMov: 'lineal', anguloMov: 0,
  resplandor: 0, tonoResplandor: 'luna',
  fuga: 0, tipoFuga: 'borde', semillaFuga: 1, preexp: 0, tonoPre: 'calido',
  efecto: '', fuerzaEfecto: 100, fechaEfecto: false,
  piel: 0, ojos: 0, cejas: 0, labios: 0, colorLabios: '#b5485a',
  caras: null, trazos: null, manchas: null,
  marco: '', grosorMarco: 100, rotulo: '', textos: null,
});

// Color de la luz en Rec.2020 lineal, y resolución a la que graba cada aparato.
const LUZ_SUJETO = { luna: [0.62, 0.80, 1.35], mar: [0.35, 1.05, 0.98], natural: [1.12, 0.98, 0.80] };
const LUZ_PREVIA = { calido: [1.7, 0.85, 0.35], magenta: [1.5, 0.45, 1.1], frio: [0.35, 0.85, 1.7], neutro: [1, 1, 1] };
const TIPOS_FUGA = ['borde', 'banda', 'destello', 'rollo'];
const TIPOS_MOV = ['lineal', 'zoom', 'giro'];
export const EFECTOS = {
  '': { nombre: 'Ninguno' }, vhs: { nombre: 'VHS', tipo: 1, corto: 480 }, super8: { nombre: 'Super 8', tipo: 2, corto: 720 },
  digicam: { nombre: 'Digicam', tipo: 3, corto: 1200 }, termica: { nombre: 'Térmica', tipo: 4, corto: 300 },
};

const LADO_HALO = 1280;   // el halo se calcula siempre a este tamaño: vista y exportación coinciden
const FONDO = [0.106, 0.106, 0.106];
const preparadas = new Map(PELICULAS.filter((p) => !p.datos).map((p) => [p.id, preparar(p)]));

/** Lee del disco las películas con datos. */
export async function cargarPeliculas() {
  const base = new URL('../peliculas/', import.meta.url);
  const leer = async (r) => { const x = await fetch(new URL(r, base)); if (!x.ok) throw new Error(`Falta ${r}`); return x; };
  const indice = await (await leer('indice.json')).json();
  await Promise.all(PELICULAS.filter((p) => p.datos).map(async (p) => {
    preparadas.set(p.id, abrirTablas(indice[p.datos], await (await leer(`${p.datos}.bin`)).arrayBuffer()));
  }));
}
export const preparada = (id) => preparadas.get(id);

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
    if (!gl.getExtension('EXT_color_buffer_float')) {
      throw new Error('La tarjeta gráfica no admite la precisión de color necesaria.');
    }
    this.maximo = gl.getParameter(gl.MAX_TEXTURE_SIZE);
    this.pLuces = this.#programa(LUCES);
    this.pDesenfoque = this.#programa(DESENFOQUE);
    this.pRevelado = this.#programa(REVELADO);
    this.pEscena = this.#programa(ESCENA);
    this.pRayo = this.#programa(RAYO);
    this.pCopia = this.#programa(COPIA);
    this.pPrevio = this.#programa(PREVIO);
    this.pEfecto = this.#programa(EFECTO);
    gl.bindVertexArray(gl.createVertexArray());
    this.fbo = gl.createFramebuffer();
    this.destinos = {};
    this.tablas = new Map();
    this.foto = null;
    this.claveHalo = this.claveOptica = this.clavePrevia = this.claveTono = '';
    this.perfil = null;          // corrección de la lente con la que se hizo la foto
    this.mascaras = {};
    this.vacia = this.#lisa([0, 0, 0, 0]);
  }

  #lisa(color) {
    const { gl } = this, tex = gl.createTexture();
    gl.activeTexture(gl.TEXTURE7);
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA8, 1, 1);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(color));
    return tex;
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
    this.clavePrevia = '';
  }

  /** Medidas de la foto acabada: encuadre (w × h) y total con marco (W × H, foto en x, y). */
  salida(a) {
    const e = encuadre(a, this.foto.w, this.foto.h);
    return { ...e, ...medidas(a.marco, e.w, e.h, a.grosorMarco) };
  }

  /** Tablas de una película en la tarjeta gráfica; se suben la primera vez que se usan. */
  #tablas(id, p) {
    let t = this.tablas.get(id);
    if (t) return t;
    const { gl } = this;
    gl.activeTexture(gl.TEXTURE7);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 2);
    t = [[p.A, p.na], [p.B, p.nb], [p.C, p.nc]].map(([datos, n]) => {
      if (!datos) return null;
      const tex = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_3D, tex);
      gl.texStorage3D(gl.TEXTURE_3D, 1, gl.RGB16F, n, n, n);
      gl.texSubImage3D(gl.TEXTURE_3D, 0, 0, 0, 0, n, n, n, gl.RGB, gl.HALF_FLOAT, datos);
      for (const f of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_3D, f, gl.LINEAR);
      for (const f of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T, gl.TEXTURE_WRAP_R]) gl.texParameteri(gl.TEXTURE_3D, f, gl.CLAMP_TO_EDGE);
      return tex;
    });
    gl.bindTexture(gl.TEXTURE_3D, null);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4);
    this.tablas.set(id, t);
    return t;
  }

  #programa(fragmento) {
    const { gl } = this;
    const prog = gl.createProgram();
    for (const [tipo, texto] of [[gl.VERTEX_SHADER, VERTICE], [gl.FRAGMENT_SHADER, fragmento]]) {
      const s = gl.createShader(tipo);
      gl.shaderSource(s, texto);
      gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS) && !gl.isContextLost()) throw new Error(gl.getShaderInfoLog(s));
      gl.attachShader(prog, s);
      gl.deleteShader(s);
    }
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS) && !gl.isContextLost()) throw new Error(gl.getProgramInfoLog(prog));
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
    if (this.foto) { gl.deleteTexture(this.foto.tex); if (this.foto.previa) gl.deleteTexture(this.foto.previa); }
    const tex = gl.createTexture();
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texStorage2D(gl.TEXTURE_2D, Math.floor(Math.log2(Math.max(w, h))) + 1, datos ? gl.RGBA16F : gl.SRGB8_ALPHA8, w, h);
    if (datos) gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, w, h, gl.RGBA, gl.HALF_FLOAT, datos);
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
      tex, w, h, lineal, base, desdeCurva, aCurva,
      fotoACurva: mulM(aCurva, A_TRABAJO[espacio]),
      curvaASrgb: mulM(inversa(A_TRABAJO.srgb), desdeCurva),
    };
    this.claveHalo = this.claveOptica = this.clavePrevia = '';
  }

  #comunes(u, a, original = false) {
    const { gl, foto } = this, e = encuadre(a, foto.w, foto.h), L = lente(this.perfil, a, foto.w, foto.h);
    this.#textura(0, (!original && foto.previa) || foto.tex, u.u_foto);
    gl.uniform2f(u.u_tam, e.w, e.h);
    gl.uniform2f(u.u_tamF, foto.w, foto.h);
    gl.uniformMatrix3fv(u.u_mapa, true, e.M);
    gl.uniform1i(u.u_remuestra, a.angulo || a.perspV || a.perspH || L ? 1 : 0);
    gl.uniform1i(u.u_lente, L ? 1 : 0);
    if (L) {
      gl.uniform4f(u.u_dist, L.q[0], L.q[1], L.q[2], L.q[3]);
      gl.uniform1f(u.u_dist4, L.q[4]);
      gl.uniform3fv(u.u_tcaR, L.tcaR); gl.uniform3fv(u.u_tcaB, L.tcaB); gl.uniform3fv(u.u_vin, L.vin);
      gl.uniform3f(u.u_radios, L.radio, L.radioVin, L.escala);
    }
    gl.uniform4f(u.u_tonal, a.luces / 100, a.sombras / 100, a.vineta / 100, (a.preexp / 100) ** 1.5 * 0.22);
    gl.uniform3fv(u.u_tonoPre, LUZ_PREVIA[a.tonoPre] ?? LUZ_PREVIA.neutro);
    gl.uniformMatrix3fv(u.u_fotoACurva, true, foto.fotoACurva);
    gl.uniformMatrix3fv(u.u_curvaATrabajo, true, foto.desdeCurva);
    gl.uniform1i(u.u_lineal, foto.lineal ? 1 : 0);
    gl.uniform1f(u.u_base, foto.base);
    gl.uniformMatrix3fv(u.u_balance, true, balance(a.temperatura, a.tinte));
    gl.uniform1i(u.u_camara, porId(a.pelicula).datos ? 1 : 0);
    gl.uniform1f(u.u_exposicion, 2 ** a.exposicion);
    gl.uniform1f(u.u_contraste, 2 ** (a.contraste / 125));
  }

  /** Ruido, manchas, retrato y nitidez: se aplican al archivo entero y se guardan hasta que cambien. */
  #previo(a) {
    const conMascara = this.mascaras.retrato && (a.piel || a.ojos || a.cejas || a.labios);
    const hace = a.ruidoLuz || a.ruidoColor || a.nitidez || a.manchas?.length || conMascara;
    const clave = hace ? JSON.stringify([a.ruidoLuz, a.ruidoColor, a.nitidez, a.manchas, conMascara && [a.piel, a.ojos, a.cejas, a.labios, a.colorLabios, a.caras]]) : 'no';
    if (clave === this.clavePrevia) return;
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
    gl.uniform2f(u.u_tamF, foto.w, foto.h);
    gl.uniform1f(u.u_escala, escala);
    gl.uniform3f(u.u_detalle, a.ruidoLuz / 100, a.ruidoColor / 100, a.nitidez / 100);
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
  }

  /** Halo de luz. Se rehace solo si cambia algo que influye en él. */
  #halo(a) {
    const { gl, foto } = this;
    const geo = [a.giro, a.voltear, a.angulo, a.perspV, a.perspH, a.recorte, a.lente, a.distorsion, a.aberracion, a.vinLente];
    const clave = JSON.stringify([a.exposicion, a.contraste, a.luces, a.sombras, a.temperatura, a.tinte, a.radioHalo, !!porId(a.pelicula).datos, geo]);
    if (clave !== this.claveHalo) {
      this.claveHalo = clave; this.claveOptica = '';
      const e = encuadre(a, foto.w, foto.h);
      const paso = Math.max(1, Math.max(e.w, e.h) / LADO_HALO);
      const w = Math.max(1, Math.round(e.w / paso)), h = Math.max(1, Math.round(e.h / paso));
      const w4 = Math.max(1, Math.ceil(w / 4)), h4 = Math.max(1, Math.ceil(h / 4));
      const luces = this.#destino('luces', w, h, gl.R16F);
      gl.useProgram(this.pLuces.prog);
      this.#comunes(this.pLuces.u, a);
      gl.uniform1f(this.pLuces.u.u_paso, paso);
      this.#hacia(luces);
      gl.drawArrays(gl.TRIANGLES, 0, 3);

      const sigma = (Math.max(foto.w, foto.h) / paso * 0.0030 * a.radioHalo) / 100;
      this.#desenfocar(luces, 'cerca', w, h, sigma);
      this.#desenfocar(this.destinos.cerca, 'lejos', w4, h4, (sigma * 3.6) / 4);
      this.pasoHalo = paso;
    }
    if (!a.niebla && !a.estrella) return;
    const optica = [!!a.niebla, !!a.estrella, a.puntas, a.largoEstrella, a.giroEstrella].join();
    if (optica === this.claveOptica) return;
    this.claveOptica = optica;
    const { w, h } = this.destinos.luces;
    if (a.niebla) {
      const n = this.#escena(a, 'niebla-0', Math.ceil(w / 4), Math.ceil(h / 4), this.pasoHalo * 4, 0);
      this.#desenfocar(n, 'niebla', n.w, n.h, Math.max(n.w, n.h) * 0.028);
    }
    if (a.estrella) this.#rayos(a, this.#escena(a, 'puntos', w, h, this.pasoHalo, 1));
  }
  #escena(a, nombre, w, h, paso, puntos) {
    const { gl } = this, { prog, u } = this.pEscena, d = this.#destino(nombre, w, h, gl.RGBA16F);
    gl.useProgram(prog);
    this.#comunes(u, a);
    this.#textura(1, this.destinos.lejos.tex, u.u_lejos);
    gl.uniform1f(u.u_paso, paso);
    gl.uniform1i(u.u_puntos, puntos);
    this.#hacia(d);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    return d;
  }
  /** Filtro de estrella: cada brazo se alarga en cuatro pasadas cortas. */
  #rayos(a, puntos) {
    const { gl } = this, { prog, u } = this.pRayo, { w, h } = puntos;
    const fin = this.#destino('rayos', w, h, gl.RGBA16F), x = this.#destino('rayo-1', w, h, gl.RGBA16F), y = this.#destino('rayo-2', w, h, gl.RGBA16F);
    this.#hacia(fin); gl.clearColor(0, 0, 0, 1); gl.clear(gl.COLOR_BUFFER_BIT);
    const sol = a.puntas > 8, brazos = a.puntas, largo = Math.max(w, h) * (0.02 + 0.16 * (a.largoEstrella / 100));
    gl.useProgram(prog);
    gl.uniform2f(u.u_pixel, 1 / w, 1 / h);
    for (let i = 0; i < brazos; i++) {
      const t = (a.giroEstrella * Math.PI) / 180 + (i * 2 * Math.PI) / brazos, corto = sol && i % 2 ? 0.45 : 1;
      gl.uniform2f(u.u_dir, Math.cos(t), Math.sin(t));
      gl.uniform1f(u.u_caida, 0.04 ** (1 / (largo * corto)));
      let entra = puntos;
      for (const [salto, d] of [[1, x], [4, y], [16, x], [64, null]]) {
        this.#textura(1, entra.tex, u.u_entra);
        gl.uniform1f(u.u_salto, salto);
        gl.uniform1f(u.u_peso, d ? 1 : 0.2);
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
    this.#previo(a);
    this.#halo(a);
    const efecto = EFECTOS[a.efecto], corte = v.corte ?? -1;
    if (!efecto?.tipo || corte >= 1e8) return this.#foto(a, destino, v);
    const { gl } = this, e = encuadre(a, this.foto.w, this.foto.h), k = efecto.corto / Math.min(e.w, e.h);
    const w = Math.max(1, Math.round(e.w * k)), h = Math.max(1, Math.round(e.h * k));
    const baja = this.#destino('baja', w, h, gl.RGBA16F);
    this.#foto(a, baja, { paso: 1 / k, trama: 0, marco: false });
    const W = destino?.w ?? this.lienzo.width, H = destino?.h ?? this.lienzo.height;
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
    gl.uniform1i(u.u_tipo, efecto.tipo); gl.uniform1i(u.u_trama, v.trama ?? 1);
    gl.uniform1f(u.u_semilla, a.semillaFuga);
    this.#hacia(destino);
    if (corte > 0) { gl.enable(gl.SCISSOR_TEST); gl.scissor(corte, 0, Math.max(0, W - corte), H); }
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.disable(gl.SCISSOR_TEST);
  }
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
    const { gl } = this, clave = JSON.stringify([a.curvas, a.ruedas]);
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
    gl.uniform1i(u.u_conMezcla, a.mezcla ? 1 : 0);
    if (a.mezcla) gl.uniform3fv(u['u_mezcla[0]'], a.mezcla.flat().map((x) => x / 100));
  }

  #foto(a, destino, { paso, desp = [0, 0], corte = -1, trama = 1, marco = true, capa = null }) {
    const { gl, foto, destinos } = this;
    const { prog, u } = this.pRevelado;
    const peli = porId(a.pelicula), p = preparadas.get(peli.id);
    gl.useProgram(prog);
    this.#comunes(u, a, corte >= 1e8);
    const m = marco ? this.salida(a) : { x: 0, y: 0 };
    gl.uniform2f(u.u_origen, m.x, m.y);
    this.#capa(u, capa);
    gl.uniform1i(u.u_limita, a.limita ? 1 : 0);      // al recortar se ve dónde acaba la foto
    this.#tono(a, u);
    this.#textura(10, a.niebla ? destinos.niebla.tex : this.vacia, u.u_niebla);
    this.#textura(11, a.estrella ? destinos.rayos.tex : this.vacia, u.u_rayos);
    this.#textura(12, this.mascaras.sujeto?.tex ?? this.vacia, u.u_mascara);
    gl.uniform4f(u.u_optica, a.niebla / 100, (a.estrella / 100) * 1.2, (a.movimiento / 100) * 0.22, a.resplandor / 100);
    const t = (a.anguloMov * Math.PI) / 180;
    gl.uniform3f(u.u_mov, TIPOS_MOV.indexOf(a.tipoMov), Math.cos(t), -Math.sin(t));
    gl.uniform3fv(u.u_tonoLuz, LUZ_SUJETO[a.tonoResplandor] ?? LUZ_SUJETO.natural);
    gl.uniform4f(u.u_fuga, (a.fuga / 100) ** 1.5 * 0.75, TIPOS_FUGA.indexOf(a.tipoFuga), a.semillaFuga, 0);
    this.#textura(1, destinos.luces.tex, u.u_luces);
    this.#textura(2, destinos.cerca.tex, u.u_cerca);
    this.#textura(3, destinos.lejos.tex, u.u_lejos);
    gl.uniform2f(u.u_desp, desp[0], desp[1]);
    gl.uniform1f(u.u_paso, paso);
    gl.uniform1f(u.u_alto, destino ? 0 : this.lienzo.height);
    gl.uniform1f(u.u_corte, corte);
    gl.uniform3fv(u.u_fondo, FONDO);
    gl.uniform1i(u.u_trama, trama);
    gl.uniformMatrix3fv(u.u_trabajoACurva, true, foto.aCurva);
    gl.uniformMatrix3fv(u.u_curvaASrgb, true, foto.curvaASrgb);
    gl.uniform1i(u.u_neutra, p.neutra ? 1 : 0);
    gl.uniform1f(u.u_copia, a.copia);
    gl.uniform1f(u.u_intensidad, a.intensidad / 100);
    gl.uniform1f(u.u_saturacion, 1 + a.saturacion / 100);
    gl.uniform1f(u.u_halo, peli.halo * (a.halo / 100) * 0.10);
    const lado = Math.max(foto.w, foto.h);
    gl.uniform3f(u.u_grano, peli.grano[0] * (a.grano / 100) * (peli.datos ? 0.03 : 0.155),
      (peli.grano[1] * (a.tamGrano / 100) * lado) / 3000, peli.grano[2]);
    gl.uniform1i(u.u_datos, peli.datos ? 1 : 0);
    const tablas = peli.datos ? this.#tablas(peli.id, p) : [null, null, null];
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
      gl.uniform1f(u.u_ajuste, p.ajuste);
    } else if (!p.neutra) {
      gl.uniformMatrix3fv(u.u_sens, true, p.sens);
      gl.uniformMatrix3fv(u.u_acop, true, p.acop);
      for (const n of ['vel', 'gamma', 'luz', 'escala', 'negro']) gl.uniform3fv(u[`u_${n}`], p[n]);
      gl.uniform2fv(u.u_pie, p.pie);
      gl.uniform2fv(u.u_hombro, p.hombro);
      gl.uniform1f(u.u_papel, p.papel);
    }
    this.#hacia(destino);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  pintar(a, vista) {
    if (this.foto) this.#revelar(a, null, vista);
  }

  /** Versión pequeña en píxeles RGBA de 8 bits, para miniaturas e histograma. */
  miniatura(a, lado) {
    const { gl, foto } = this, e = encuadre(a, foto.w, foto.h);
    const paso = Math.max(e.w, e.h) / lado;
    const w = Math.max(1, Math.round(e.w / paso)), h = Math.max(1, Math.round(e.h / paso));
    this.#revelar(a, this.#destino('mini', w, h, gl.RGBA8), { paso, marco: false });
    const datos = new Uint8ClampedArray(w * h * 4);
    gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, datos);
    return new ImageData(datos, w, h);
  }

  /**
   * Foto acabada por bloques. `bits` 8 o 16. `escala` 1 es el tamaño completo.
   * `capa(x, y, w, h, escala)` dibuja el marco y los textos de cada bloque.
   */
  async *exportar(a, bits, { escala = 1, capa } = {}) {
    const { gl } = this, m = this.salida(a), W = Math.max(1, Math.round(m.W * escala)), H = Math.max(1, Math.round(m.H * escala));
    const lado = bits === 16 ? 1024 : 2048;
    for (let y = 0; y < H; y += lado) {
      for (let x = 0; x < W; x += lado) {
        const w = Math.min(lado, W - x), h = Math.min(lado, H - y);
        const d = this.#destino('bloque', w, h, bits === 16 ? gl.RGBA32F : gl.RGBA8);
        this.#revelar(a, d, { paso: 1 / escala, desp: [x, y], trama: bits === 16 ? 0 : 1, capa: capa?.(x, y, w, h, escala) });
        const datos = bits === 16 ? new Float32Array(w * h * 4) : new Uint8ClampedArray(w * h * 4);
        gl.readPixels(0, 0, w, h, gl.RGBA, bits === 16 ? gl.FLOAT : gl.UNSIGNED_BYTE, datos);
        yield { x, y, w, h, datos, W, H };
        await new Promise((r) => setTimeout(r));   // deja respirar a la interfaz
      }
    }
    for (const n of ['bloque', 'capa']) if (this.destinos[n]) { gl.deleteTexture(this.destinos[n].tex); delete this.destinos[n]; }
  }
}
