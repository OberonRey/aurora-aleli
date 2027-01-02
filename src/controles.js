// Controles del panel. Cada uno edita un campo de los ajustes de la foto.
import { AJUSTES, EFECTOS, conDistancia, conPapel } from './motor/motor.js';
import { hayNitidez } from './motor/locales.js';
import { MARCOS } from './motor/marco.js';
import { TALLA, esPrisma } from './motor/prisma.js';
import { PAPELES, porId } from './motor/peliculas.js';
import { DE_FOTO, elegida, inicio } from './motor/capas.js';

const signo = (v, d = 0) => `${v > 0 ? '+' : v < 0 ? '−' : ''}${Math.abs(v).toFixed(d).replace('.', ',')}`;
const llano = (v) => String(Math.round(v));
const pct = (id, nombre, max, extra) => ({ id, nombre, min: 0, max, paso: 1, texto: llano, ...extra });
const bi = (id, nombre, extra) => ({ id, nombre, min: -100, max: 100, paso: 1, texto: (v) => signo(v), ...extra });
const ev = (id, nombre, ayuda) => ({ id, nombre, ayuda, min: -3, max: 3, paso: 0.05, texto: (v) => signo(v, 2) });
const grados = (v) => `${signo(v, 1)}°`;
const lista = (id, nombre, opciones, extra) => ({ id, nombre, opciones, ...extra });
const hueco = (id) => ({ hueco: id });
const nombres = (o, ...claves) => Object.entries(o).filter(([k]) => !claves.length || claves.includes(k)).map(([k, v]) => [k, v.nombre]);

const deVidrio = (a) => !!a.vidrio && !esPrisma(a);
/** Apartados de Efectos y los ajustes que encienden algo en cada uno. */
export const SUBS = { efectos: { lente: ['Lente', 'optica'], luz: ['Luz', 'reluz', 'resplandor'], prisma: ['Prisma', esPrisma, 'arcoiris', 'chispas'], vidrio: ['Vidrio', deVidrio], filtros: ['Filtros', 'estrella', 'niebla'], movimiento: ['Movimiento', 'movimiento'], camara: ['Cámara', 'efecto'] } };

/** Ajustes que toca cada control propio, para saber si un apartado está cambiado y poder restablecerlo. */
const DE_HUECO = { niveles: ['niveles'], curvas: ['curvas'], ruedas: ['ruedas'], mezcla: ['mezcla'], tonopiel: ['pielRef'], primarios: ['primarios'], ruido: ['ruidoIA'], lentes: ['optica'], marcos: ['marco'], distancias: ['foco', 'margenFoco'], reluz: ['reluz'], prismas: ['vidrio'], talla: ['corteVidrio'], cristal: ['centroVidrio'], centroarco: ['centroArco'], manchas: ['manchas'], textos: ['textos'], recorte: ['recorte', 'proporcion', 'giro', 'voltear'] };
const NEUTROS = ['corteVidrio', 'semillaFuga', 'colorLabios', 'lut', 'centroVidrio', 'semillaArco'];
export const camposDe = (s) => [...new Set([...s.controles, ...(s.finos ?? [])].flatMap((c) => (c.hueco ? DE_HUECO[c.hueco] ?? [] : [c.id])))].filter((k) => k in AJUSTES);
const cambiado = (a, k) => { const v = inicio(elegida(a))[k] ?? AJUSTES[k]; return a[k] !== v && JSON.stringify(a[k]) !== JSON.stringify(v); }, conPeli = (a) => !porId(a.pelicula).neutra;

export const PESTANAS = {
  pelicula: [
    { titulo: 'Negativo', controles: [
      { ...ev('negativo', 'Exposición', 'Como disparar el carrete con menos o más luz. El laboratorio corrige el brillo y queda el carácter: negros lavados al bajar, tonos pastel al subir'), soloPelicula: true },
      { id: 'forzado', nombre: 'Forzado', min: -2, max: 3, paso: 0.5, soloPelicula: true, ayuda: 'Revelar más o menos tiempo: sube o baja el contraste y el grano', texto: (v) => signo(v, 1) },
    ] },
    { titulo: 'Copia', controles: [
      pct('intensidad', 'Intensidad', 100, { soloPelicula: true }),
      pct('granoSolo', 'Grano', 200, { si: (a) => !conPeli(a), ayuda: 'Grano de plata sin cambiar el color. 100 es el de una película de ISO 400' }),
      pct('grano', 'Grano', 200, { si: conPeli, ayuda: '100 es el grano natural de la película elegida' }),
      pct('halo', 'Halo de luz', 300, { soloPelicula: true, ayuda: 'Halation. 100 es el natural de la película elegida' }),
      ev('copia', 'Brillo de copia', 'Aclara u oscurece la copia sin cambiar cómo se expuso la película'),
    ], finos: [
      pct('tamGrano', 'Tamaño del grano', 250, { min: 50 }),
      pct('radioHalo', 'Extensión del halo', 200, { min: 25, soloPelicula: true }),
    ] },
    { titulo: 'Papel y filtros', si: conPapel, controles: [
      lista('papel', 'Papel', [['', 'El suyo', 'El papel que mejor va con esta película'], ...PAPELES.map((p) => [p.id, p.nombre, `${p.nota}\nDatos: ${p.base}`])]),
      bi('filtroAm', 'Filtro amarillo', { min: -30, max: 30, paso: 0.5, texto: (v) => signo(v, v % 1 ? 1 : 0), pista: 'linear-gradient(to right, #c9a93f, #777, #5573bd)', ayuda: 'Como en la ampliadora: con más filtro amarillo la copia pierde amarillo y se vuelve azulada' }),
      bi('filtroMa', 'Filtro magenta', { min: -30, max: 30, paso: 0.5, texto: (v) => signo(v, v % 1 ? 1 : 0), pista: 'linear-gradient(to right, #b05fa0, #777, #5f9a63)', ayuda: 'Como en la ampliadora: con más filtro magenta la copia pierde magenta y se vuelve verdosa' }),
    ] },
    { titulo: 'Tabla de color', si: (a) => a.lut, controles: [pct('fuerzaLut', 'Intensidad de la tabla', 100), { id: 'lut', boton: 'Quitar la tabla', cambia: () => null }] },
    { titulo: 'Fugas de luz', controles: [
      pct('fuga', 'Cantidad', 100),
      lista('tipoFuga', 'Tipo', [['borde', 'Borde'], ['banda', 'Banda'], ['destello', 'Destello'], ['rollo', 'Fin de rollo']]),
      { id: 'semillaFuga', boton: 'Probar otra forma', si: (a) => a.fuga > 0, cambia: (v) => (v % 997) + 1 },
    ] },
    { titulo: 'Película preexpuesta', controles: [
      pct('preexp', 'Cantidad', 100, { ayuda: 'Una luz tenue antes de la toma: levanta y tiñe las sombras' }),
      lista('tonoPre', 'Color', [['calido', 'Cálido'], ['magenta', 'Magenta'], ['frio', 'Frío'], ['neutro', 'Neutro']], { ayuda: 'Al elegir un color se enciende con una cantidad suave' }),
    ] },
  ],
  luz: [
    { titulo: 'Tono', controles: [
      hueco('auto'),
      ev('exposicion', 'Exposición', 'Luz que recibe la película, en pasos de cámara'),
      bi('contraste', 'Contraste'), bi('luces', 'Luces'), bi('sombras', 'Sombras'),
      bi('blancos', 'Blancos', { ayuda: 'Hasta dónde llega lo más claro' }), bi('negros', 'Negros', { ayuda: 'Hasta dónde llega lo más oscuro' }),
      bi('vineta', 'Viñeta', { ayuda: 'Negativo oscurece las esquinas; positivo las aclara' }),
    ] },
    { titulo: 'Presencia', controles: [
      bi('textura', 'Textura', { ayuda: 'El detalle mediano: piel, tela, corteza. Negativo lo suaviza' }), bi('claridad', 'Claridad', { ayuda: 'Da volumen a los tonos medios sin halos. Negativo crea un aire suave' }),
      bi('neblina', 'Quitar neblina', { ayuda: 'Limpia la bruma y recupera color. Negativo la añade' }),
    ] },
    { titulo: 'Curvas', controles: [hueco('curvas')] },
    { titulo: 'Niveles', cerrada: true, controles: [hueco('niveles')] },
    { titulo: 'Detalle y ruido', cerrada: true, controles: [
      pct('nitidez', 'Nitidez', 100, { ayuda: 'Marca el detalle fino. Se aprecia con la foto al 100 %' }),
      { id: 'radioNitidez', nombre: 'Radio', min: 0.5, max: 3, paso: 0.1, texto: (v) => v.toFixed(1).replace('.', ','), si: hayNitidez, ayuda: 'Grosor del detalle, en píxeles: bajo para pelo y tejidos, alto para fotos algo blandas' },
      pct('lisasNitidez', 'Proteger zonas lisas', 100, { si: hayNitidez, ayuda: 'Deja fuera la piel y el cielo. Hacia la derecha solo se marcan los bordes claros' }),
      pct('ruidoLuz', 'Grano digital', 100, { ayuda: 'Suaviza el ruido de luz del sensor' }), pct('ruidoColor', 'Ruido de color', 100, { ayuda: 'Quita las manchas de color de las sombras' }), hueco('ruido'),
    ] },
  ],
  color: [
    { titulo: 'Balance de blancos', controles: [
      hueco('balance'),
      bi('temperatura', 'Temperatura', { pista: 'linear-gradient(to right, #5b83b5, #777, #c1914f)' }),
      bi('tinte', 'Tinte', { pista: 'linear-gradient(to right, #5f9a63, #777, #a866a0)' }),
    ] },
    { titulo: 'Intensidad', controles: [
      bi('vibranza', 'Vibranza', { ayuda: 'Aviva los colores apagados y respeta la piel' }), bi('saturacion', 'Saturación', { ayuda: 'Todos los colores por igual' }),
    ] },
    { titulo: 'Ruedas de color', controles: [hueco('ruedas')] },
    { titulo: 'Mezcla por colores', cerrada: true, controles: [hueco('mezcla')] },
    { titulo: 'Tono de piel', cerrada: true, controles: [
      hueco('tonopiel'),
      bi('pielTono', 'Tono', { pista: 'linear-gradient(to right, #c97a86, #c99478, #c4a566)' }), bi('pielSat', 'Saturación'), bi('pielLuz', 'Luz'),
      pct('pielIgual', 'Igualar', 100, { ayuda: 'Acerca rojeces y zonas amarillentas a un mismo tono' }),
    ] },
    { titulo: 'Primarios', cerrada: true, controles: [hueco('primarios')] },
  ],
  zonas: [{ titulo: '', controles: [hueco('locales')] }],
  efectos: [
    { titulo: '', controles: [hueco('etiquetas')] },
    { sub: 'lente', titulo: 'Lente', controles: [
      hueco('lentes'),
      lista('formaLente', 'Forma de las luces', [['burbuja', 'Burbujas'], ['corazon', 'Corazones'], ['estrella', 'Estrellas'], ['aro', 'Aros']], { si: (a) => a.optica === 'formas' }),
      pct('desenfoque', 'Desenfoque', 100, { ayuda: 'Como abrir el diafragma', si: (a) => a.optica && a.optica !== 'ojo' }),
      pct('brilloLente', 'Brillo de las luces', 100, { si: (a) => ['moderna', 'remolino', 'formas', 'anamorfica', 'petalos', 'maqueta'].includes(a.optica) }),
      pct('haloClasica', 'Halo suave', 100, { si: (a) => a.optica === 'clasica' }),
      lista('tonoAnam', 'Tratamiento del cristal', [['azul', 'Azul'], ['oro', 'Oro'], ['limpio', 'Limpio']], { si: (a) => a.optica === 'anamorfica' }),
      pct('destello', 'Rayo de luz', 100, { si: (a) => a.optica === 'anamorfica' }),
      pct('reflejo', 'Reflejo', 100, { si: (a) => a.optica === 'anamorfica' }),
      pct('radioPetalo', 'Zona nítida', 60, { si: (a) => a.optica === 'petalos' }),
      pct('anchoMaqueta', 'Franja nítida', 80, { si: (a) => a.optica === 'maqueta' }),
      { id: 'giroMaqueta', nombre: 'Inclinación', min: -90, max: 90, paso: 1, texto: grados, si: (a) => a.optica === 'maqueta' },
      pct('fuerzaOjo', 'Curvatura', 100, { si: (a) => a.optica === 'ojo' }),
      { id: 'ojoRedondo', casilla: 'Imagen redonda sobre negro', si: (a) => a.optica === 'ojo' },
      hueco('ancho'),
    ] },
    { sub: 'lente', titulo: 'Enfoque', si: conDistancia, controles: [hueco('distancias')] },
    { sub: 'luz', titulo: 'Reiluminar', controles: [hueco('reluz')] },
    { sub: 'prisma', titulo: 'Prisma delante del objetivo', cuando: esPrisma, controles: [
      hueco('prismas'), hueco('talla'),
      pct('fuerzaVidrio', 'Desplazamiento', 100, { en: 'desplaza', si: (a) => ['cristal', 'fantasma', 'repite'].includes(a.vidrio), ayuda: 'Cuánto se aparta cada copia de la foto' }),
      pct('fuerzaVidrio', 'Fuerza', 100, { en: 'refleja', si: (a) => ['reflejo', 'caleido', 'anillo'].includes(a.vidrio) }),
      pct('tamVidrio', 'Tamaño', 100, { en: 'tamPrisma', min: 10, si: (a) => ['cristal', 'caleido', 'repite', 'anillo'].includes(a.vidrio) }),
      pct('arcoVidrio', 'Arcoíris', 100, { si: esPrisma, ayuda: 'Cuánto separa los colores. En 0, el cristal es limpio' }),
      pct('bordeVidrio', 'Suavidad', 100, { si: esPrisma, ayuda: 'De un corte nítido a un borde que se funde con la foto, como un prisma pegado al objetivo' }),
      pct('transpVidrio', 'Transparencia', 100, { si: (a) => ['cristal', 'fantasma', 'repite'].includes(a.vidrio), ayuda: 'Cuánto se ve la foto a través de las copias. En la repetición, se desvanecen con la distancia' }),
      { id: 'giroVidrio', en: 'giroPrisma', nombre: 'Giro', min: -180, max: 180, paso: 1, texto: (v) => `${signo(v)}°`, si: (a) => esPrisma(a) && a.vidrio !== 'anillo' },
      { id: 'dosLados', casilla: 'Repetir a los dos lados', si: (a) => a.vidrio === 'repite' },
      { id: 'sujetoVidrio', casilla: 'No tocar al sujeto', si: esPrisma },
      hueco('notaprisma'), hueco('cristal'),
    ], finos: [
      pct('opPrisma', 'Opacidad', 100, { si: esPrisma }),
      bi('luzPrisma', 'Luz', { si: esPrisma, ayuda: 'De las copias, sin tocar el centro' }),
      bi('satPrisma', 'Color', { si: esPrisma, ayuda: 'De copias en blanco y negro a colores más vivos' }),
      bi('tonoPrisma', 'Calidez', { si: esPrisma, ayuda: 'Hacia la izquierda, frías; hacia la derecha, cálidas' }),
      bi('escalaPrisma', 'Escala', { si: (a) => ['cristal', 'fantasma', 'repite'].includes(a.vidrio), ayuda: 'Cada copia se ve más pequeña o más grande que la foto' }),
      { id: 'copiasPrisma', nombre: 'Número de copias', min: 1, max: 6, paso: 1, texto: llano, si: (a) => a.vidrio === 'fantasma' },
      bi('balancePrisma', 'Equilibrio', { si: (a) => a.vidrio === 'fantasma', ayuda: 'Da más fuerza a las copias de un lado' }),
      pct('mesaPrisma', 'Cara del centro', 100, { si: (a) => a.vidrio === 'caleido' || (a.vidrio === 'cristal' && !!TALLA[a.corteVidrio]?.mesa) }),
      pct('mesaPrisma', 'Grosor del anillo', 100, { en: 'grosorAnillo', si: (a) => a.vidrio === 'anillo' }),
      pct('ondasPrisma', 'Ondas', 100, { si: (a) => a.vidrio === 'reflejo', ayuda: 'El reflejo se mueve como en el agua' }),
      pct('caePrisma', 'Se oscurece al alejarse', 100, { si: (a) => ['reflejo', 'repite'].includes(a.vidrio) }),
      pct('veloPrisma', 'Neblina', 100, { si: (a) => esPrisma(a) && a.vidrio !== 'caleido' }),
      pct('filoPrisma', 'Brillo del canto', 100, { si: (a) => ['cristal', 'reflejo', 'repite'].includes(a.vidrio), ayuda: 'Se nota con poca suavidad' }),
      pct('centroPrisma', 'Centro limpio', 100, { si: (a) => ['cristal', 'fantasma'].includes(a.vidrio), ayuda: 'Un círculo sin efecto. Arrastra el rombo sobre la foto para colocarlo' }),
    ] },
    { sub: 'prisma', titulo: 'Arcoíris sobre la foto', controles: [
      pct('arcoiris', 'Cantidad', 100, { ayuda: 'La luz de colores que deja un prisma al sol' }),
      lista('tipoArco', 'Forma', [['franja', 'Franja'], ['arco', 'Arco'], ['destellos', 'Destellos']], { si: (a) => a.arcoiris > 0 }),
      pct('colorArco', 'Color', 100, { si: (a) => a.arcoiris > 0, ayuda: 'De una luz casi blanca, con los bordes apenas teñidos, a colores vivos' }),
      pct('largoArco', 'Largo', 100, { si: (a) => a.arcoiris > 0 }),
      pct('anchoArco', 'Ancho', 100, { si: (a) => a.arcoiris > 0 }),
      { id: 'giroArco', nombre: 'Giro', min: -180, max: 180, paso: 1, texto: (v) => `${signo(v)}°`, si: (a) => a.arcoiris > 0 },
      bi('curvaArco', 'Curva', { si: (a) => a.arcoiris > 0 && a.tipoArco === 'franja' }),
      pct('vetasArco', 'Vetas de luz', 100, { si: (a) => a.arcoiris > 0 && a.tipoArco !== 'arco', ayuda: 'De una luz lisa a las vetas de un cristal irregular' }),
      bi('tonoArco', 'Tono', { si: (a) => a.arcoiris > 0, ayuda: 'Hacia la izquierda, más frío; hacia la derecha, más cálido' }),
      { id: 'arcoDetras', casilla: 'Detrás del sujeto', si: (a) => a.arcoiris > 0 },
      hueco('centroarco'),
      { id: 'semillaArco', boton: 'Probar otra forma', si: (a) => a.arcoiris > 0, cambia: (v) => (v % 997) + 1 },
    ] },
    { sub: 'prisma', titulo: 'Luces de cristal', controles: [
      pct('chispas', 'Cantidad', 100, { ayuda: 'Cada foco de luz pequeño se abre en colores. Luce de noche, con bombillas o reflejos' }),
      lista('brazosChispa', 'Brazos', [[2, '2'], [4, '4'], [6, '6'], [8, '8']], { si: (a) => a.chispas > 0 }),
      pct('largoChispa', 'Alcance', 100, { si: (a) => a.chispas > 0 }),
      pct('colorChispa', 'Color', 100, { si: (a) => a.chispas > 0, ayuda: 'De rayos casi blancos a colores puros' }),
      bi('tonoChispa', 'Tono', { si: (a) => a.chispas > 0 }),
      pct('giroChispa', 'Giro', 90, { si: (a) => a.chispas > 0, texto: (v) => `${v}°` }),
    ] },
    { sub: 'vidrio', titulo: 'Vidrio delante de la foto', cuando: deVidrio, controles: [
      lista('vidrio', '', [['', 'Ninguno'], ['acanalado', 'Acanalado'], ['esmerilado', 'Esmerilado']], { como: (v) => (['acanalado', 'esmerilado'].includes(v) ? v : '') }),
      pct('fuerzaVidrio', 'Fuerza', 100, { si: deVidrio }),
      pct('anchoVidrio', 'Grosor del dibujo', 100, { si: deVidrio }),
      { id: 'giroVidrio', nombre: 'Ángulo', min: -180, max: 180, paso: 1, texto: grados, si: (a) => a.vidrio === 'acanalado' },
      lista('zonaVidrio', 'Dónde', [['todo', 'Toda la foto'], ['fondo', 'Detrás del sujeto'], ['ventana', 'Con una ventana'], ['pintado', 'Pintado']], { si: deVidrio }),
      pct('tamVidrio', 'Tamaño', 100, { min: 10, si: (a) => deVidrio(a) && a.zonaVidrio === 'ventana' }),
      hueco('pintavidrio'),
    ] },
    { sub: 'filtros', titulo: 'Filtros de lente', controles: [
      pct('estrella', 'Estrella', 100, { ayuda: 'Rayos en los focos de luz pequeños' }),
      lista('puntas', 'Puntas', [[2, '2'], [4, '4'], [6, '6'], [8, '8'], [16, 'Sol']], { si: (a) => a.estrella > 0 }),
      pct('largoEstrella', 'Largo de los rayos', 100, { si: (a) => a.estrella > 0 }),
      pct('giroEstrella', 'Giro', 90, { si: (a) => a.estrella > 0, texto: (v) => `${v}°` }),
      pct('niebla', 'Niebla', 100, { ayuda: 'Filtro difusor: las luces florecen y baja el contraste' }),
    ] },
    { sub: 'movimiento', titulo: 'Movimiento', controles: [
      pct('movimiento', 'Cantidad', 100, { ayuda: 'Exposición larga. Marca el sujeto para que quede nítido' }),
      lista('tipoMov', 'Tipo', [['lineal', 'Lineal'], ['zoom', 'Zoom'], ['giro', 'Giro']], { si: (a) => a.movimiento > 0 }),
      { id: 'anguloMov', nombre: 'Dirección', min: -90, max: 90, paso: 1, texto: (v) => `${signo(v)}°`, si: (a) => a.movimiento > 0 && a.tipoMov === 'lineal' },
    ] },
    { sub: 'luz', titulo: 'Sujeto que brilla', controles: [
      pct('resplandor', 'Cantidad', 100),
      lista('figuraLuz', 'Figura', [['iluminada', 'Iluminada'], ['luz', 'Hecha de luz']], { si: (a) => a.resplandor > 0 }),
      lista('tonoResplandor', 'Noche', [['luna', 'Luna'], ['mar', 'Mar'], ['natural', 'Natural']], { si: (a) => a.resplandor > 0 }),
      hueco('sujeto'),
    ] },
    { sub: 'camara', titulo: 'Cámara antigua', controles: [
      lista('efecto', 'Aparato', nombres(EFECTOS)),
      lista('modeloDigi', 'Cámara', [[2001, 'De 2001'], [2004, 'De 2004'], [2007, 'De 2007']], { si: (a) => a.efecto === 'digicam' }),
      lista('paleta', 'Colores', [['hierro', 'Hierro'], ['blanco', 'Blanco caliente'], ['negro', 'Negro caliente'], ['arcoiris', 'Arcoíris'], ['artico', 'Ártico'], ['lava', 'Lava'], ['nocturna', 'Visión nocturna']], { si: (a) => a.efecto === 'termica' }),
      pct('fuerzaEfecto', 'Intensidad', 100, { si: (a) => a.efecto }),
      { id: 'fechaEfecto', casilla: 'Fecha en la imagen', si: (a) => ['vhs', 'digicam'].includes(a.efecto) },
      { id: 'semillaFuga', boton: 'Cambiar defectos', si: (a) => ['vhs', 'super8'].includes(a.efecto), cambia: (v) => (v % 997) + 1 },
    ] },
  ],
  encuadre: [
    { titulo: 'Recorte', sinOjo: true, controles: [hueco('recorte')] },
    { titulo: 'Enderezar', sinOjo: true, controles: [
      hueco('enderezar'),
      { id: 'angulo', nombre: 'Ángulo', min: -45, max: 45, paso: 0.1, texto: grados, encuadra: true },
      bi('perspV', 'Vertical', { encuadra: true, ayuda: 'Endereza edificios que se cierran hacia arriba o hacia abajo' }), bi('perspH', 'Horizontal', { encuadra: true, ayuda: 'Corrige fachadas vistas de lado' }), bi('aspecto', 'Aspecto', { encuadra: true, ayuda: 'Estira a lo ancho o a lo alto' }),
    ] },
    { titulo: 'Lente', controles: [
      hueco('lente'),
      bi('distorsion', 'Distorsión', { ayuda: 'Positivo corrige líneas abombadas; negativo, hundidas', encuadra: true }),
      bi('aberracion', 'Bordes de color', { ayuda: 'Corrige el filo rojo y azul en las esquinas' }),
      bi('vinLente', 'Esquinas', { ayuda: 'Positivo aclara las esquinas que oscurece la lente' }),
    ] },
  ],
  retrato: [
    { titulo: 'Zonas de la cara', controles: [hueco('zonas')] },
    { titulo: 'Retoque', controles: [
      pct('piel', 'Limpiar piel', 100, { ayuda: 'Atenúa manchas y rojeces. Conserva poros y volumen' }),
      pct('ojos', 'Aclarar ojos', 100), pct('cejas', 'Definir cejas', 100), pct('labios', 'Color de labios', 100),
      { id: 'colorLabios', nombre: 'Tono', colores: ['#c98a84', '#b5485a', '#a11f33', '#7c2440', '#c4573f', '#8f5a4c'], si: (a) => a.labios > 0 },
    ] },
    { titulo: 'Manchas', controles: [hueco('manchas')] },
  ],
  marco: [
    { titulo: 'Marco', sinOjo: true, controles: [
      hueco('marcos'),
      pct('grosorMarco', 'Grosor', 250, { min: 30, si: (a) => ['escaneo', 'blanco', 'negro', 'sello'].includes(a.marco) }),
      lista('formaSello', 'Forma', [['apaisado', 'Apaisado'], ['vertical', 'Vertical'], ['cuadrado', 'Cuadrado'], ['redondo', 'Redondo'], ['ovalado', 'Ovalado'], ['triangular', 'Triángulo']], { si: (a) => a.marco === 'sellos' }),
      lista('numSellos', 'Cuántos', [[1, '1'], [2, '2'], [3, '3'], [4, '4'], [6, '6'], [9, '9']], { si: (a) => a.marco === 'sellos' }),
      pct('tamSello', 'Tamaño', 100, { min: 20, si: (a) => a.marco === 'sellos' }),
      { id: 'papelSello', nombre: 'Papel', colores: ['#efe9dc', '#ffffff', '#d9c7a6', '#b9c4b4', '#a9bccb', '#1c1c1c'], si: (a) => a.marco === 'sellos' },
      { id: 'semillaFuga', boton: 'Cambiar el giro', si: (a) => a.marco === 'sellos', cambia: (v) => (v % 997) + 1 },
      { id: 'rotulo', nombre: 'Rótulo', escribe: 'Escribe en el marco', si: (a) => a.marco && !['escaneo', 'sellos'].includes(a.marco) },
    ] },
    { titulo: 'Texto', sinOjo: true, controles: [hueco('textos')] },
  ],
};

const el = (tag, props = {}, ...hijos) => { const e = Object.assign(document.createElement(tag), props); e.append(...hijos.filter((h) => h != null)); return e; };
export { el, signo };
export const icono = (d) => { const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'), p = document.createElementNS(s.namespaceURI, 'path'); s.setAttribute('viewBox', '0 0 20 20'); s.setAttribute('aria-hidden', 'true'); p.setAttribute('d', d); s.append(p); return s; };
const FLECHA = 'm7.5 5 5 5-5 5', OJO = 'M2.5 10S5.200 5 10 5s7.500 5 7.500 5-2.700 5-7.500 5-7.500-5-7.500-5M10 12.200a2.200 2.200 0 1 0 0-4.400 2.200 2.200 0 0 0 0 4.400', VUELVE = 'M4 4.500v4h4M4.300 8.300A6.200 6.200 0 1 1 3.900 11.600';

/** Un control deslizante suelto. `alMover(v)` mientras se arrastra, `alSoltar()` al terminar. */
export function deslizador(def, alMover, alSoltar) {
  const { id, en, min, max, paso = 1, texto = llano, inicial = AJUSTES[id] ?? 0 } = def;
  const caja = el('div', { className: `control${def.pista ? ' color' : ''}`, title: def.ayuda ?? '' });
  const rotulo = el('label', { htmlFor: `c-${en ?? id}`, textContent: def.nombre });
  const numero = el('input', { type: 'text', inputMode: 'decimal', spellcheck: false });
  numero.setAttribute('aria-label', `${def.nombre}, valor`);
  const barra = el('input', { type: 'range', id: `c-${en ?? id}`, min, max, step: paso });
  if (def.pista) barra.style.setProperty('--pista', def.pista);
  caja.append(rotulo, numero, barra);
  const poner = (v) => {
    barra.value = v;
    if (document.activeElement !== numero) numero.value = texto(v);
    barra.setAttribute('aria-valuetext', texto(v));
    const en = (x) => ((x - min) / (max - min)) * 100, cero = min < 0 ? 0 : min;
    barra.style.setProperty('--de', `${Math.min(en(v), en(cero))}%`);
    barra.style.setProperty('--a', `${Math.max(en(v), en(cero))}%`);
    caja.classList.toggle('tocado', v !== inicial);
  };
  const fijar = (v) => { poner(v); alMover(v); alSoltar(); };
  barra.addEventListener('input', () => { poner(+barra.value); alMover(+barra.value); });
  barra.addEventListener('change', alSoltar);
  for (const e of [barra, rotulo]) e.addEventListener('dblclick', (q) => { q.preventDefault(); fijar(inicial); });
  numero.addEventListener('focus', () => numero.select());
  numero.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') numero.blur();
    if (e.key === 'Escape') { numero.value = ''; numero.blur(); }
    e.stopPropagation();
  });
  numero.addEventListener('blur', () => {
    const v = parseFloat(numero.value.replace('−', '-').replace(',', '.'));
    if (Number.isFinite(v) && numero.value !== texto(+barra.value)) fijar(+(Math.round(Math.min(max, Math.max(min, v)) / paso) * paso).toFixed(2));
    else poner(+barra.value);
  });
  return { caja, poner, activar: (si) => { barra.disabled = numero.disabled = !si; caja.classList.toggle('inactivo', !si); } };
}

/** Grupo de opciones con una elegida. */
export function opciones(nombre, lista, elegir, columna) {
  const caja = el('div', { className: `opciones${columna ? ' columna' : ''}` });
  const grupo = el('div', { className: 'fichas' });
  grupo.setAttribute('role', 'radiogroup'); grupo.setAttribute('aria-label', nombre || 'Opciones');
  if (nombre) caja.append(el('span', { textContent: nombre }));
  const botones = lista.map(([v, t, title = '']) => {
    const b = el('button', { type: 'button', className: 'opcion', textContent: t, title, onclick: () => elegir(v) });
    b.setAttribute('role', 'radio'); grupo.append(b); return [v, b];
  });
  grupo.addEventListener('keydown', (e) => {
    const d = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key]; if (!d) return;
    e.preventDefault(); const i = botones.findIndex(([, b]) => b === document.activeElement), q = botones[(i + d + botones.length) % botones.length];
    q[1].focus(); elegir(q[0]);
  });
  caja.append(grupo);
  return { caja, poner: (v) => botones.forEach(([x, b], i) => { const si = x === v; b.setAttribute('aria-checked', si); b.tabIndex = si || (!i && !botones.some(([q]) => q === v)) ? 0 : -1; }) };
}

/**
 * Construye las pestañas del panel. `mover(id, v, encuadra)` cambia un valor; `soltar` cierra el cambio;
 * `huecos[nombre](caja)` rellena los controles propios de cada herramienta y puede devolver su `poner(ajustes)`.
 */
export function crearControles(raiz, { mover, soltar, huecos, alSub, restaurar, ver, alPlegar }) {
  const todos = [], subs = {}, pliegues = new Map();
  const crear = (def, padre) => {
    if (def.hueco) {
      const caja = el('div', { className: 'hueco' }); padre.append(caja);
      const poner = huecos[def.hueco]?.(caja);
      return todos.push({ poner: (a) => poner?.(a) });
    }
    let c;
    const fijar = (v) => { mover(def.id, v, def.encuadra); soltar(); };
    if (def.opciones) { let ultimo; const o = opciones(def.nombre, def.opciones, (v) => !(def.como && v === ultimo) && fijar(v), def.columna); c = { caja: o.caja, poner: (v) => o.poner(ultimo = def.como ? def.como(v) : v) }; }
    else if (def.boton) { let ultimo; const b = el('button', { type: 'button', className: 'boton borde', textContent: def.boton, onclick: () => fijar(def.cambia(ultimo)) }); c = { caja: b, poner: (v) => { ultimo = v; } }; }
    else if (def.casilla) { const q = el('input', { type: 'checkbox', onchange: () => fijar(q.checked) }); c = { caja: el('label', { className: 'casilla' }, q, def.casilla), poner: (v) => { q.checked = v; } }; }
    else if (def.colores) {
      const caja = el('div', { className: 'colores' }), libre = el('input', { type: 'color', title: 'Otro color', oninput: () => mover(def.id, libre.value), onchange: soltar });
      const b = def.colores.map((k) => { const x = el('button', { type: 'button', title: k, style: `background:${k}`, onclick: () => fijar(k) }); x.setAttribute('aria-label', `Tono ${k}`); return x; });
      caja.append(...b, libre); c = { caja, poner: (v) => { libre.value = v; b.forEach((x, i) => x.setAttribute('aria-pressed', def.colores[i] === v)); } };
    } else if (def.escribe) {
      const q = el('input', { type: 'text', className: 'campo', placeholder: def.escribe, maxLength: 80, oninput: () => mover(def.id, q.value), onchange: soltar });
      q.setAttribute('aria-label', def.nombre); q.addEventListener('keydown', (e) => e.stopPropagation());
      c = { caja: q, poner: (v) => { if (document.activeElement !== q) q.value = v; } };
    } else c = deslizador(def, (v) => mover(def.id, v, def.encuadra), soltar);
    padre.append(c.caja);
    todos.push({ poner(a, conPelicula) {
      c.poner(a[def.id]);
      if (def.si) c.caja.hidden = !def.si(a);
      if (def.soloPelicula) c.activar(conPelicula);
    } });
  };
  for (const [clave, secciones] of Object.entries(PESTANAS)) {
    const hoja = el('div', { className: 'hoja', id: `hoja-${clave}`, hidden: true }); hoja.setAttribute('role', 'tabpanel');
    let fila;
    for (const s of secciones) {
      if (s.sub && !fila) {
        fila = opciones('', Object.entries(SUBS[clave]).map(([k, [n]]) => [k, n]), (v) => subs[clave](v)); fila.caja.classList.add('subs'); hoja.append(fila.caja);
        const chips = [...fila.caja.querySelectorAll('.opcion')];
        subs[clave] = (v) => { fila.poner(v); for (const q of hoja.querySelectorAll('[data-sub]')) q.classList.toggle('fuera', q.dataset.sub !== v); alSub?.(clave, v); };
        todos.push({ poner: (a) => Object.values(SUBS[clave]).forEach(([, ...ids], i) => chips[i].classList.toggle('con', ids.some((k) => (k.call ? k(a) : a[k])))) });
      }
      const sec = el('section', { className: 'seccion' }), cuerpo = el('div', { className: 'cuerpo' }), campos = camposDe(s);
      if (s.titulo) {
        const abre = el('button', { type: 'button', className: 'pliega' }, s.sub ? null : icono(FLECHA), el('span', { textContent: s.titulo }), el('i', { className: 'punto' })), cab = el('h3', {}, abre);
        if (s.sub) abre.disabled = true;
        else { const poner = (si) => { cuerpo.hidden = !si; abre.setAttribute('aria-expanded', si); }; poner(!s.cerrada); pliegues.set(s.titulo, poner); abre.onclick = () => { const si = cuerpo.hidden; poner(si); alPlegar?.(s.titulo, si); }; }
        if (campos.length) {
          const ojo = el('button', { type: 'button', className: 'accion ojo', title: `Mantén pulsado para ver la foto sin ${s.titulo.toLowerCase()}` }, icono(OJO)), quita = el('button', { type: 'button', className: 'accion', title: `Restablecer ${s.titulo.toLowerCase()}`, onclick: () => restaurar?.(campos) }, icono(VUELVE));
          ojo.setAttribute('aria-label', ojo.title); quita.setAttribute('aria-label', quita.title);
          const mira = (si) => () => { ver?.(si ? campos : null); ojo.classList.toggle('mirando', si); };
          ojo.addEventListener('pointerdown', (e) => { if (e.button) return; ojo.setPointerCapture(e.pointerId); mira(true)(); }); ojo.addEventListener('lostpointercapture', mira(false)); ojo.addEventListener('blur', mira(false));
          ojo.addEventListener('keydown', (e) => { if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) { e.preventDefault(); mira(true)(); } }); ojo.addEventListener('keyup', mira(false));
          if (!s.sinOjo) cab.append(ojo); cab.append(quita);
          const menores = s.controles.filter((c) => c.si).map((c) => c.id), propios = campos.filter((k) => !NEUTROS.includes(k) && !menores.includes(k)); todos.push({ poner: (a) => sec.classList.toggle('cambiada', s.cuando ? !!s.cuando(a) : propios.some((k) => cambiado(a, k))) });
        }
        sec.append(cab);
      }
      sec.append(cuerpo);
      if (s.sub) sec.dataset.sub = s.sub;
      // Lo que arregla el archivo es de la foto entera: con una capa elegida no se enseña.
      const deFoto = ['pelicula', 'luz', 'color', 'efectos'].includes(clave) && campos.length > 0 && campos.every((k) => DE_FOTO.includes(k));
      if (s.si || deFoto) todos.push({ poner: (a) => { sec.hidden = (s.si && !s.si(a)) || (deFoto && elegida(a) > 0); } });
      s.controles.forEach((c) => crear(c, cuerpo));
      if (s.finos) { const mas = el('details', {}, el('summary', { textContent: 'Ajuste fino' })); s.finos.forEach((c) => crear(c, mas)); cuerpo.append(mas); if (s.finos.every((c) => c.si)) todos.push({ poner: (a) => { mas.hidden = !s.finos.some((c) => c.si(a)); } }); }
      hoja.append(sec);
    }
    raiz.append(hoja);
  }
  return { poner: (ajustes, conPelicula) => todos.forEach((c) => c.poner(ajustes, conPelicula)), sub: (clave, v) => subs[clave](v), plegar: (m) => { for (const [t, si] of Object.entries(m ?? {})) pliegues.get(t)?.(si); } };
}
