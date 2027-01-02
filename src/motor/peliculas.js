// Dos familias:
//  - con `datos`: tablas generadas por spektrafilm a partir de fichas de fabricante (ver src/peliculas).
//  - el resto: looks propios hechos a ojo, con estos parámetros:
//
//  sens    mezcla entre capas en luz lineal [r<-g, r<-b, g<-r, g<-b, b<-r, b<-g]
//  bn      pesos de una emulsión en blanco y negro (sustituye a sens)
//  vel     velocidad de cada capa, en pasos (define hacia dónde vira al sobre/subexponer)
//  gamma   pendiente de cada capa
//  pie     [posición, suavidad] donde las sombras dejan de registrar, en pasos bajo el gris
//  hombro  [posición, suavidad] donde las luces se comprimen, en pasos sobre el gris
//  acop    fuerza de los acopladores de color (saturación en densidad)
//  giro    desvíos de tono entre capas, mismo orden que sens
//  papel   contraste de la copia
//  negro / gris / blanco   color de salida para negro, gris medio y blanco de la foto
//  grano   [cantidad, tamaño, independencia de color]
//  halo    fuerza natural del halo de luz

const G = 0.18;
const gris = (r, g, b) => [G * r, G * g, G * b];

export const PELICULAS = [
  {
    id: 'neutra', nombre: 'Sin película', iso: '', nota: 'La foto tal como salió de la cámara.',
    neutra: true, grano: [0, 1, 0], halo: 0,
  },
  { id: 'jara', nombre: 'Jara', iso: '400', datos: 'portra400', base: 'Kodak Portra 400 sobre papel Portra Endura',
    nota: 'Retrato. Piel natural, contraste suave y mucho margen en las luces.', grano: [1.0, 1.1, 0.55], halo: 0.35 },
  { id: 'trigo', nombre: 'Trigo', iso: '200', datos: 'gold200', base: 'Kodak Gold 200 sobre papel Supra Endura',
    nota: 'Foto familiar. Cálida, viva y con contraste medio.', grano: [0.95, 1.0, 0.6], halo: 0.9 },
  { id: 'cobalto', nombre: 'Cobalto', iso: '100', datos: 'ektar100', base: 'Kodak Ektar 100 sobre papel Endura Premier',
    nota: 'Paisaje. Color denso, grano muy fino y sombras profundas.', grano: [0.5, 0.75, 0.5], halo: 0.35 },
  { id: 'feria', nombre: 'Feria', iso: '400', datos: 'ultramax400', base: 'Kodak UltraMax 400 sobre papel Supra Endura',
    nota: 'Todo terreno. Colores alegres y grano visible.', grano: [1.25, 1.15, 0.65], halo: 0.9 },
  { id: 'menta', nombre: 'Menta', iso: '400', datos: 'pro400h', base: 'Fujifilm Pro 400H sobre papel Crystal Archive',
    nota: 'Luz de día suave. Verdes frescos y piel clara.', grano: [1.0, 1.1, 0.55], halo: 0.35 },
  { id: 'neon', nombre: 'Neón', iso: '500T', datos: 'vision500t', base: 'Kodak Vision3 500T sobre copia de cine 2383',
    nota: 'Cine. Negros hondos, luces cálidas y sombras frías.', grano: [1.15, 1.15, 0.6], halo: 0.6 },
  { id: 'selva', nombre: 'Selva', iso: '100', datos: 'velvia100', base: 'Fujifilm Velvia 100, diapositiva',
    nota: 'Naturaleza. Verdes limpios, negros firmes y poco margen.', grano: [0.4, 0.75, 0.45], halo: 0.35 },
  { id: 'archivo', nombre: 'Archivo', iso: '64', datos: 'kodachrome64', base: 'Kodak Kodachrome 64, diapositiva',
    nota: 'Revista de época. Rojos firmes y tonos sobrios.', grano: [0.45, 0.8, 0.4], halo: 0.6 },
  { id: 'lirio', nombre: 'Lirio', iso: '160', datos: 'portra160', base: 'Kodak Portra 160 sobre papel Portra Endura',
    nota: 'Retrato con luz. Grano fino, piel limpia y color contenido.', grano: [0.6, 0.9, 0.5], halo: 0.35 },
  { id: 'vela', nombre: 'Vela', iso: '800', datos: 'portra800', base: 'Kodak Portra 800 sobre papel Portra Endura',
    nota: 'Poca luz. Piel cálida y grano presente pero suave.', grano: [1.4, 1.25, 0.6], halo: 0.35 },
  { id: 'vela1', nombre: 'Vela +1', iso: '1600', datos: 'portra800f1', base: 'Kodak Portra 800 forzada un paso sobre papel Portra Endura',
    nota: 'Noche y conciertos. Más contraste y sombras cerradas.', grano: [1.75, 1.3, 0.6], halo: 0.35 },
  { id: 'vela2', nombre: 'Vela +2', iso: '3200', datos: 'portra800f2', base: 'Kodak Portra 800 forzada dos pasos sobre papel Portra Endura',
    nota: 'Casi sin luz. Contraste alto y grano grueso.', grano: [2.1, 1.4, 0.6], halo: 0.35 },
  { id: 'barrio', nombre: 'Barrio', iso: '200', datos: 'c200', base: 'Fujifilm C200 sobre papel Crystal Archive',
    nota: 'Cámara de bolsillo. Sombras verdosas y luces cálidas.', grano: [1.0, 1.05, 0.6], halo: 0.9 },
  { id: 'patio', nombre: 'Patio', iso: '400', datos: 'xtra400', base: 'Fujifilm X-Tra 400 sobre papel Crystal Archive',
    nota: 'Diario y calle. Contraste vivo y verdes con carácter.', grano: [1.3, 1.15, 0.65], halo: 0.9 },
  { id: 'cronica', nombre: 'Crónica', iso: '200D', datos: 'verita200d', base: 'Kodak Verita 200D sobre copia de cine 2383',
    nota: 'Cine de día. Contraste marcado y aire de época.', grano: [0.9, 1.05, 0.55], halo: 0.6 },
  { id: 'mediodia', nombre: 'Mediodía', iso: '50D', datos: 'vision50d', base: 'Kodak Vision3 50D sobre copia de cine 2383',
    nota: 'Cine a pleno sol. El grano más fino y color limpio.', grano: [0.45, 0.8, 0.5], halo: 0.6 },
  { id: 'estreno', nombre: 'Estreno', iso: '250D', datos: 'vision250d', base: 'Kodak Vision3 250D sobre copia de cine 2383',
    nota: 'Cine de día. Equilibrada, con sombras frías.', grano: [0.85, 1.0, 0.55], halo: 0.6 },
  { id: 'estudio', nombre: 'Estudio', iso: '200T', datos: 'vision200t', base: 'Kodak Vision3 200T sobre copia de cine 2383',
    nota: 'Cine de interior. Tonos suaves y grano discreto.', grano: [0.75, 0.95, 0.55], halo: 0.6 },
  { id: 'cumbre', nombre: 'Cumbre', iso: '100', datos: 'provia100f', base: 'Fujifilm Provia 100F, diapositiva',
    nota: 'Color neutro y nítido, con negros firmes.', grano: [0.4, 0.75, 0.45], halo: 0.35 },
  { id: 'glaciar', nombre: 'Glaciar', iso: '100', datos: 'ektachrome100', base: 'Kodak Ektachrome 100, diapositiva',
    nota: 'Luz limpia, azules claros y grano casi invisible.', grano: [0.4, 0.75, 0.45], halo: 0.35 },
  {
    id: 'alba', nombre: 'Alba', iso: '160', nota: 'Retrato. Contraste suave, piel cálida y luces que se abren.',
    sens: [0.06, 0.01, 0.04, 0.03, 0.01, 0.06], vel: [0.05, 0, -0.08], gamma: [0.70, 0.70, 0.68],
    pie: [-5.2, 1.0], hombro: [5.2, 1.5], acop: 1.12, giro: [0.02, -0.03, 0.03, 0, -0.02, 0.05],
    papel: 1.62, negro: [0.0046, 0.0042, 0.0050], gris: gris(1.07, 1.02, 0.95), blanco: [0.965, 0.95, 0.915],
    grano: [0.55, 0.9, 0.5], halo: 0.7,
  },
  {
    id: 'litoral', nombre: 'Litoral', iso: '100', nota: 'Aire limpio. Azules frescos y grano muy fino.',
    sens: [0.05, 0.02, 0.03, 0.05, 0.0, 0.05], vel: [-0.05, 0, 0.08], gamma: [0.72, 0.72, 0.72],
    pie: [-5.6, 0.9], hombro: [4.8, 1.3], acop: 1.2, giro: [0.03, -0.05, 0.0, 0.06, -0.05, 0.03],
    papel: 1.72, negro: [0.0020, 0.0030, 0.0044], gris: gris(0.96, 1.02, 1.04), blanco: [0.93, 0.96, 0.965],
    grano: [0.4, 0.75, 0.5], halo: 0.5,
  },
  {
    id: 'siena', nombre: 'Siena', iso: '200', nota: 'Verano y álbum familiar. Dorados densos y rojos cálidos.',
    sens: [0.05, 0.0, 0.03, 0.02, 0.0, 0.08], vel: [0.10, 0, -0.18], gamma: [0.74, 0.72, 0.68],
    pie: [-4.7, 1.0], hombro: [4.4, 1.3], acop: 1.24, giro: [0.0, -0.02, 0.05, -0.02, 0.0, 0.08],
    papel: 1.72, negro: [0.0058, 0.0038, 0.0030], gris: gris(1.12, 1.01, 0.84), blanco: [0.965, 0.935, 0.85],
    grano: [0.8, 1.05, 0.6], halo: 1.0,
  },
  {
    id: 'bosque', nombre: 'Bosque', iso: '400', nota: 'Verdes profundos, sombras frías y tono sobrio.',
    sens: [0.07, 0.02, 0.02, 0.05, 0.01, 0.07], vel: [-0.08, 0.04, 0.02], gamma: [0.72, 0.72, 0.70],
    pie: [-4.8, 1.1], hombro: [4.6, 1.4], acop: 1.08, giro: [0.04, -0.02, 0.02, 0.05, -0.02, 0.08],
    papel: 1.72, negro: [0.0026, 0.0048, 0.0046], gris: gris(0.96, 1.04, 0.96), blanco: [0.94, 0.955, 0.915],
    grano: [1.0, 1.15, 0.6], halo: 0.8,
  },
  {
    id: 'umbral', nombre: 'Umbral', iso: '500T', nota: 'Noche y luz artificial. Sombras azules y halo marcado.',
    sens: [0.06, 0.02, 0.03, 0.05, 0.01, 0.08], vel: [0.06, 0, 0.08], gamma: [0.68, 0.69, 0.68],
    pie: [-5.6, 1.2], hombro: [5.6, 1.6], acop: 1.14, giro: [0.0, -0.04, 0.02, 0.05, -0.05, 0.05],
    papel: 1.74, negro: [0.0022, 0.0038, 0.0062], gris: gris(0.90, 1.00, 1.14), blanco: [0.965, 0.945, 0.915],
    grano: [1.1, 1.2, 0.65], halo: 2.0,
  },
  {
    id: 'cenit', nombre: 'Cénit', iso: '50', nota: 'Diapositiva. Color intenso, negros firmes y poco margen.',
    sens: [0.05, 0.01, 0.03, 0.03, 0.01, 0.05], vel: [0, 0, 0], gamma: [0.90, 0.90, 0.92],
    pie: [-4.4, 0.7], hombro: [3.4, 0.8], acop: 1.08, giro: [0.0, -0.03, 0.02, 0.0, -0.04, 0.02],
    papel: 1.5, negro: [0.0012, 0.0012, 0.0018], gris: gris(0.98, 0.96, 0.98), blanco: [0.965, 0.965, 0.96],
    grano: [0.3, 0.7, 0.4], halo: 0.35,
  },
  { id: 'ceniza', nombre: 'Ceniza', iso: '200', datos: 'trix', mono: true, base: 'Kodak Tri-X Reversal 7266, blanco y negro de cine, positivo directo',
    nota: 'Blanco y negro con carácter. Contraste alto, negros llenos y luces limpias.', grano: [2.1, 1.25, 0], halo: 0.35 },
  { id: 'plata', nombre: 'Plata', iso: '250', datos: 'doublex', mono: true, base: 'Kodak Double-X 5222 sobre copia de cine 2302',
    nota: 'Blanco y negro de cine clásico. Grises ricos y paso suave a las luces.', grano: [1.7, 1.15, 0], halo: 0.35 },
  {
    id: 'grafito', nombre: 'Grafito', iso: '400', nota: 'Blanco y negro de reportaje. Grano presente y negros hondos.',
    bn: [0.34, 0.46, 0.20], vel: [0, 0, 0], gamma: [0.80, 0.80, 0.80],
    pie: [-4.6, 0.9], hombro: [4.4, 1.2], acop: 1, giro: [0, 0, 0, 0, 0, 0],
    papel: 1.8, negro: [0.0024, 0.0024, 0.0024], gris: gris(0.98, 0.98, 0.98), blanco: [0.955, 0.955, 0.95],
    grano: [1.3, 1.25, 0], halo: 0.9,
  },
  {
    id: 'niebla', nombre: 'Niebla', iso: '100', nota: 'Blanco y negro suave. Grises largos y copia algo cálida.',
    bn: [0.24, 0.56, 0.20], vel: [0, 0, 0], gamma: [0.66, 0.66, 0.66],
    pie: [-5.4, 1.2], hombro: [5.2, 1.6], acop: 1, giro: [0, 0, 0, 0, 0, 0],
    papel: 1.6, negro: [0.0066, 0.0060, 0.0053], gris: gris(1.06, 1.03, 0.98), blanco: [0.93, 0.915, 0.88],
    grano: [0.6, 0.9, 0], halo: 0.7,
  },
];

/** Papeles para copiar cualquier negativo en color, del más suave al más contrastado. El nombre dice lo que hacen, medido en fotos. */
export const PAPELES = [
  { id: 'portra', nombre: 'Suave', base: 'Kodak Portra Endura', nota: 'El menos contrastado. Sombras abiertas, bueno para piel' },
  { id: 'crystal', nombre: 'Fresco', base: 'Fujifilm Crystal Archive', nota: 'Algo menos cálido, con verdes limpios' },
  { id: 'supra', nombre: 'Equilibrado', base: 'Kodak Supra Endura', nota: 'Contraste medio y color vivo' },
  { id: 'edge', nombre: 'Laboratorio', base: 'Kodak Ektacolor Edge', nota: 'El de las copias de tienda. Color contenido y luces claras' },
  { id: 'premier', nombre: 'Brillante', base: 'Kodak Endura Premier', nota: 'Contraste alto y blancos luminosos' },
  { id: 'ultra', nombre: 'Intenso', base: 'Kodak Ultra Endura', nota: 'El más contrastado y cálido' },
  { id: 'cine', nombre: 'Cine', base: 'Kodak Vision 2383', nota: 'Copia de proyección. Negros hondos y luces recogidas' },
  { id: 'cineplus', nombre: 'Cine profundo', base: 'Kodak Vision Premier 2393', nota: 'Como Cine, con más color y negros aún más llenos' },
];

export const porId = (id) => PELICULAS.find((p) => p.id === id) ?? PELICULAS[0];
