import { VERTICE, LUCES, DESENFOQUE, REVELADO } from './shaders.js';
import { A_TRABAJO, abrirTablas, balance, inversa, mulM, preparar } from './curva.js';
import { PELICULAS, porId } from './peliculas.js';

export const AJUSTES = Object.freeze({
  pelicula: 'jara', intensidad: 100,
  exposicion: 0, contraste: 0, copia: 0,
  temperatura: 0, tinte: 0, saturacion: 0,
  grano: 100, tamGrano: 100, halo: 100, radioHalo: 100,
});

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
    gl.bindVertexArray(gl.createVertexArray());
    this.fbo = gl.createFramebuffer();
    this.destinos = {};
    this.tablas = new Map();
    this.foto = null;
    this.claveHalo = '';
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
    if (this.foto) gl.deleteTexture(this.foto.tex);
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
    this.claveHalo = '';
  }

  #comunes(u, a) {
    const { gl, foto } = this;
    this.#textura(0, foto.tex, u.u_foto);
    gl.uniform2f(u.u_tam, foto.w, foto.h);
    gl.uniformMatrix3fv(u.u_fotoACurva, true, foto.fotoACurva);
    gl.uniformMatrix3fv(u.u_curvaATrabajo, true, foto.desdeCurva);
    gl.uniform1i(u.u_lineal, foto.lineal ? 1 : 0);
    gl.uniform1f(u.u_base, foto.base);
    gl.uniformMatrix3fv(u.u_balance, true, balance(a.temperatura, a.tinte));
    gl.uniform1i(u.u_camara, porId(a.pelicula).datos ? 1 : 0);
    gl.uniform1f(u.u_exposicion, 2 ** a.exposicion);
    gl.uniform1f(u.u_contraste, 2 ** (a.contraste / 125));
  }

  /** Halo de luz. Se rehace solo si cambia algo que influye en él. */
  #halo(a) {
    const clave = [a.exposicion, a.contraste, a.temperatura, a.tinte, a.radioHalo, !!porId(a.pelicula).datos].join();
    if (clave === this.claveHalo) return;
    this.claveHalo = clave;
    const { gl, foto } = this;
    const paso = Math.max(1, Math.max(foto.w, foto.h) / LADO_HALO);
    const w = Math.max(1, Math.round(foto.w / paso)), h = Math.max(1, Math.round(foto.h / paso));
    const w4 = Math.max(1, Math.ceil(w / 4)), h4 = Math.max(1, Math.ceil(h / 4));
    const F = gl.R16F;
    const luces = this.#destino('luces', w, h, F);
    gl.useProgram(this.pLuces.prog);
    this.#comunes(this.pLuces.u, a);
    gl.uniform1f(this.pLuces.u.u_paso, paso);
    this.#hacia(luces);
    gl.drawArrays(gl.TRIANGLES, 0, 3);

    const sigma = (Math.max(w, h) * 0.0030 * a.radioHalo) / 100;
    this.#desenfocar(luces, 'cerca', w, h, sigma);
    this.#desenfocar(this.destinos.cerca, 'lejos', w4, h4, (sigma * 3.6) / 4);
  }

  #desenfocar(entra, sale, w, h, sigma) {
    const { gl } = this;
    const { prog, u } = this.pDesenfoque;
    const medio = this.#destino(`${sale}-medio`, w, h, gl.R16F);
    const fin = this.#destino(sale, w, h, gl.R16F);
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

  /** Revela en el destino indicado (null = pantalla). */
  #revelar(a, destino, { paso, desp = [0, 0], corte = -1, trama = 1 }) {
    this.#halo(a);
    const { gl, foto, destinos } = this;
    const { prog, u } = this.pRevelado;
    const peli = porId(a.pelicula), p = preparadas.get(peli.id);
    gl.useProgram(prog);
    this.#comunes(u, a);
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
    const { gl, foto } = this;
    const paso = Math.max(foto.w, foto.h) / lado;
    const w = Math.max(1, Math.round(foto.w / paso)), h = Math.max(1, Math.round(foto.h / paso));
    this.#revelar(a, this.#destino('mini', w, h, gl.RGBA8), { paso });
    const datos = new Uint8ClampedArray(w * h * 4);
    gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, datos);
    return new ImageData(datos, w, h);
  }

  /** Resolución completa por bloques. `bits` 8 o 16. Entrega cada bloque según termina. */
  async *exportar(a, bits) {
    const { gl, foto } = this;
    const lado = bits === 16 ? 1024 : 2048;
    for (let y = 0; y < foto.h; y += lado) {
      for (let x = 0; x < foto.w; x += lado) {
        const w = Math.min(lado, foto.w - x), h = Math.min(lado, foto.h - y);
        const d = this.#destino('bloque', w, h, bits === 16 ? gl.RGBA32F : gl.RGBA8);
        this.#revelar(a, d, { paso: 1, desp: [x, y], trama: bits === 16 ? 0 : 1 });
        const datos = bits === 16 ? new Float32Array(w * h * 4) : new Uint8ClampedArray(w * h * 4);
        gl.readPixels(0, 0, w, h, gl.RGBA, bits === 16 ? gl.FLOAT : gl.UNSIGNED_BYTE, datos);
        yield { x, y, w, h, datos };
        await new Promise((r) => setTimeout(r));   // deja respirar a la interfaz
      }
    }
    if (this.destinos.bloque) { gl.deleteTexture(this.destinos.bloque.tex); delete this.destinos.bloque; }
  }
}
