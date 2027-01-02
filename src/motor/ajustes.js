// Todo lo que se puede ajustar en una foto, con su valor de partida.
export const AJUSTES = Object.freeze({
  pelicula: 'neutra', intensidad: 100, papel: '', filtroAm: 0, filtroMa: 0,
  exposicion: 0, contraste: 0, copia: 0, negativo: 0, forzado: 0, blancos: 0, negros: 0,
  temperatura: 0, tinte: 0, saturacion: 0, vibranza: 0,
  pielTono: 0, pielSat: 0, pielLuz: 0, pielIgual: 0, pielRef: null, primarios: null,
  grano: 100, granoSolo: 0, tamGrano: 100, halo: 100, radioHalo: 100,
  luces: 0, sombras: 0, vineta: 0,
  ruidoLuz: 0, ruidoColor: 0, nitidez: 0, radioNitidez: 1, lisasNitidez: 25,
  claridad: 0, textura: 0, neblina: 0, zonas: null,
  giro: 0, voltear: false, angulo: 0, perspV: 0, perspH: 0, aspecto: 0, recorte: null, proporcion: '',
  lente: false, distorsion: 0, aberracion: 0, vinLente: 0,
  curvas: null, ruedas: null, mezcla: null,
  niebla: 0, estrella: 0, puntas: 4, largoEstrella: 50, giroEstrella: 45,
  movimiento: 0, tipoMov: 'lineal', anguloMov: 0,
  resplandor: 0, figuraLuz: 'iluminada', tonoResplandor: 'luna',
  fuga: 0, tipoFuga: 'borde', semillaFuga: 1, preexp: 0, tonoPre: 'calido',
  efecto: '', fuerzaEfecto: 100, fechaEfecto: false, modeloDigi: 2004, paleta: 'hierro',
  piel: 0, ojos: 0, cejas: 0, labios: 0, colorLabios: '#b5485a',
  caras: null, trazos: null, manchas: null,
  marco: '', grosorMarco: 100, rotulo: '', textos: null,
  formaSello: 'apaisado', numSellos: 1, tamSello: 85, papelSello: '#efe9dc', centroSello: null,
  optica: '', desenfoque: 45, foco: null, margenFoco: 5, brilloLente: 50, formaLente: 'burbuja',
  tonoAnam: 'azul', destello: 50, reflejo: 25, haloClasica: 45, centroLente: null, radioPetalo: 22,
  anchoMaqueta: 16, giroMaqueta: 0, fuerzaOjo: 60, ojoRedondo: false,
  vidrio: '', anchoVidrio: 35, fuerzaVidrio: 50, giroVidrio: 0, zonaVidrio: 'todo', corteVidrio: 'hexagono', centroVidrio: null, tamVidrio: 50,
  luzPrisma: 0, satPrisma: 0, tonoPrisma: 0, veloPrisma: 50, filoPrisma: 50, opPrisma: 100, centroPrisma: 0, escalaPrisma: 0, mesaPrisma: 50, copiasPrisma: 2, balancePrisma: 0, ondasPrisma: 0, caePrisma: 0,
  curvaArco: 0, vetasArco: 50, tonoArco: 0, colorChispa: 72, tonoChispa: 0, arcoVidrio: 25, bordeVidrio: 45, transpVidrio: 0, dosLados: false, sujetoVidrio: false, arcoiris: 0, tipoArco: 'franja', centroArco: null, giroArco: -25, largoArco: 50, anchoArco: 30, colorArco: 40, semillaArco: 1, arcoDetras: false, chispas: 0, brazosChispa: 6, largoChispa: 40, giroChispa: 15,
  reluz: null, niveles: null, lut: null, fuerzaLut: 100, ruidoIA: 0, ruidoMedio: true, pausa: null,
  capas: null, capa: 0,
});
/** Efectos que se pueden pausar o quitar enteros: el ajuste que los enciende. */
export const EFECTO_DE = { optica: '', vidrio: '', arcoiris: 0, chispas: 0, reluz: null, estrella: 0, niebla: 0, movimiento: 0, resplandor: 0, fuga: 0, preexp: 0, efecto: '' };
/** Los ajustes tal como se ven: sin los efectos en pausa. */
export const activos = (a) => (a.pausa?.length ? { ...a, ...Object.fromEntries(a.pausa.map((k) => [k, EFECTO_DE[k]])) } : a);
