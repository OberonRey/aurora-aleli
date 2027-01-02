// Puente con el programa de Windows. En el navegador no existe y lo demás sigue funcionando.
const tauri = window.__TAURI__;
export const esPrograma = !!tauri;
const pide = (orden, cuerpo, headers) => tauri.core.invoke(orden, cuerpo, headers && { headers: Object.fromEntries(Object.entries(headers).map(([k, v]) => [k, encodeURIComponent(v)])) });
const bytes = async (blob) => new Uint8Array(await blob.arrayBuffer());
const NADA = new Uint8Array();

// Las fotos llegan por memoria compartida con el programa: no se copian entre procesos.
const esperas = new Map();
let numero = 0;
if (esPrograma) {
  window.chrome.webview.addEventListener('sharedbufferreceived', (e) => {
    const c = e.additionalData, buffer = e.getBuffer(), lista = esperas.get(c.id);
    esperas.delete(c.id);
    if (!lista) return window.chrome.webview.releaseBuffer(buffer);
    const inicio = Math.ceil(c.vista / 8) * 8;
    lista({
      ...c,
      vista: c.vista ? new Blob([new Uint8Array(buffer, 0, c.vista).slice()], { type: 'image/jpeg' }) : null,
      datos: new Uint16Array(buffer, inicio, c.pixeles),
      close: () => window.chrome.webview.releaseBuffer(buffer),
    });
  });
}
async function foto(orden, cuerpo, headers = {}) {
  const id = ++numero, llega = new Promise((r) => esperas.set(id, r));
  try { await pide(orden, cuerpo, { ...headers, id }); } catch (e) { esperas.delete(id); throw e; }
  return llega;
}

/** Archivo del disco. La interfaz solo conoce su nombre y su clave: el programa sabe dónde está. */
export class Archivo { constructor(name, id) { this.name = name; this.id = id; } }
const archivo = (v) => (v ? new Archivo(v.nombre, v.id) : null);
const de = async (f) => (f instanceof Archivo ? [NADA, { foto: f.id }] : [await bytes(f), {}]);

export const elegirFoto = async () => archivo(await pide('elegir_foto'));
/** Fotos con las que se ha abierto el programa, o que le han llegado después. Las de Lightroom traen `lightroom: true`. */
export const recibidas = async () => (esPrograma ? (await pide('recibidas')).map((v) => ({ ...v, archivo: archivo(v), guardada: v.guardada && { id: v.guardada.id, archivo: archivo(v.guardada) } })) : []);
export const alRecibir = (f) => { if (esPrograma) tauri.event.listen('recibidas', f); };
export const lightroom = {
  estado: () => pide('lightroom_estado'), conectar: (si) => pide('lightroom_conectar', { si }), ver: () => pide('lightroom_ver'),
  /** Falla con «confirmar» si el archivo no es una copia recién hecha y nadie ha confirmado que se sustituya. */
  destino: (id, confirmado = false, tope = 10) => pide('lightroom_destino', { id, confirmado, tope }), aSalvo: (id) => pide('lightroom_a_salvo', { id }), partidas: (vaciar = false) => pide('lightroom_partidas', { vaciar }), omitir: (id) => pide('lightroom_omitir', { id }),
  xmp: async (id) => new Uint8Array(await pide('lightroom_xmp', { id })),
};
export const deBiblioteca = async (id) => archivo(await pide('elegir_id', { id }));
export const alSoltar = (arrastrar, soltar, carpeta) => {
  tauri.event.listen('arrastre', (e) => arrastrar(e.payload));
  tauri.event.listen('soltada', (e) => soltar(e.payload.map(archivo)));
  tauri.event.listen('carpeta', (e) => carpeta(e.payload));
};
export const leer = async (f) => (f instanceof Archivo ? new Blob([await pide('leer_foto', NADA, { foto: f.id })]) : f);
/** `completo`: true lo revela de una vez a tamaño real; 'media' da solo la versión rápida, sin intención de completarla. */
export const abrirRaw = async (f, completo = false) => { const [b, h] = await de(f); return foto('abrir_raw', b, { ...h, completo: completo === 'media' ? 2 : completo ? 1 : 0 }); };
export const completarRaw = () => foto('completar_raw', NADA);
const avances = new Map(); if (esPrograma) tauri.event.listen('avance-raw', (e) => avances.get(e.payload.id)?.(e.payload.v));
/** Revela el RAW quitando el ruido antes de formar el color. `avance(v)` devuelve false para cancelar. Falla con «sensor» si el sensor no es Bayer. */
export const limpiarRaw = async (f, avance) => { const [b, h] = await de(f), id = numero + 1; avances.set(id, (v) => { if (avance(v) === false) pide('cancelar_raw'); }); try { return await foto('limpiar_raw', b, h); } finally { avances.delete(id); } };
export const abrirTiff = async (f) => { const [b, h] = await de(f); return foto('abrir_tiff', b, h); };
export const buscarCaras = (gris, ancho, alto) => pide('buscar_caras', gris, { ancho, alto });

export const iaEstado = () => pide('ia_estado');
export const iaMirar = (cual, datos, ancho, alto) => pide('ia_mirar', datos, { cual, ancho, alto });
export const iaObjeto = (x, y, talla) => pide('ia_mirar', NADA, { cual: 'objeto', x, y, talla });
/** Descarga de modelos de IA y consulta de versión: lo único que usa Internet, y solo con permiso. */
export const modelos = { lista: () => pide('modelos_lista'), bajar: (cuales) => pide('modelos_bajar', { cuales }), cancelar: () => pide('modelos_cancelar'), quitar: (cual) => pide('modelos_quitar', { cual }) };
export const alDescargar = (f) => tauri.event.listen('descarga', (e) => f(e.payload));
export const version = { ultima: () => pide('version_ultima'), pagina: () => pide('version_pagina') };
export const iaSoltar = (cual) => pide('ia_soltar', { cual });

export const listarFotos = () => pide('listar_fotos');
export const anadirCarpeta = () => pide('anadir_carpeta');
export const quitarCarpeta = (indice) => pide('quitar_carpeta', { indice });
export const metadatos = (ids) => pide('metadatos', { ids });
export const guardarVista = async (id, blob) => pide('guardar_vista', blob ? await bytes(blob) : NADA, { foto: id });
/** Los identificadores que empiezan por «r:» son referencias, no fotos de la biblioteca. */
export const urlFoto = (id, { lado = 400, tipo = 'vista', v = 0 } = {}) => (id.startsWith('r:') ? `http://foto.localhost/ref/${id.slice(2)}?l=${lado}` : `http://foto.localhost/${tipo}/${id}?l=${lado}&v=${v}`);
export const urlMedio = (id) => `http://foto.localhost/medio/${id}`;
export const elegirMedios = (sonido = false) => pide('elegir_medios', { sonido });
/** Guarda una grabación de voz y la devuelve como un sonido más. */
export const guardarGrabacion = async (blob) => pide('guardar_grabacion', await bytes(blob));
export const iaEscuchar = async (muestras, idioma) => JSON.parse(new TextDecoder().decode(await pide('ia_mirar', new Uint8Array(muestras.buffer, muestras.byteOffset, muestras.byteLength), { cual: 'subtitulos', idioma })));
export const guardarReferencia = async (id, blob) => pide('guardar_referencia', blob ? await bytes(blob) : NADA, { id });

export const leerDatos = async (nombre) => JSON.parse(esPrograma ? await pide('leer_datos', { nombre }) : localStorage.getItem(`aurora-${nombre}`) ?? 'null');
export const guardarDatos = async (nombre, valor) => { const texto = JSON.stringify(valor); if (esPrograma) await pide('guardar_datos', { nombre, texto }); else localStorage.setItem(`aurora-${nombre}`, texto); };

export const listaCopias = () => pide('copias_lista');
export const guardarCopia = () => pide('copia_guardar');
export const recuperarCopia = (nombre) => pide('copia_recuperar', { nombre });

export const elegirDestino = (nombre, extension) => pide('elegir_destino', { nombre, extension });
/** Envía el archivo por trozos: un libro o un TIFF grande no necesita estar entero en memoria dos veces. */
export async function guardar(blob) { const T = 1 << 25; let r; for (let i = 0; i === 0 || i < blob.size; i += T) r = await pide('guardar', await bytes(blob.slice(i, i + T)), { primera: i === 0 ? 1 : 0, ultima: i + T >= blob.size ? 1 : 0 }); return r; }
export const elegirCarpetaDestino = () => pide('elegir_carpeta_destino');
export const guardarEnCarpeta = async (nombre, blob) => pide('guardar_en_carpeta', await bytes(blob), { nombre });
export const copiarFotos = (fotos) => pide('copiar_fotos', { fotos });
const icc = {}; export const perfilDe = async (cual = 'srgb') => (icc[cual] ??= esPrograma ? new Uint8Array(await pide('perfil_color', { cual })) : null);
export const perfilSrgb = () => perfilDe('srgb');

/** Guarda un archivo donde elija el usuario. Devuelve false si cancela. `hacer()` crea el contenido después de elegir. */
export async function guardarComo(nombre, hacer) {
  const ext = nombre.split('.').pop();
  if (esPrograma && !await elegirDestino(nombre, ext)) return false;
  const blob = await hacer();
  if (esPrograma) await guardar(blob);
  else { const url = URL.createObjectURL(blob); Object.assign(document.createElement('a'), { href: url, download: nombre }).click(); setTimeout(() => URL.revokeObjectURL(url), 60000); }
  return blob;
}
